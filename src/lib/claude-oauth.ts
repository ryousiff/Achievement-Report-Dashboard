import { createHash, randomBytes } from "crypto";
import { db } from "@/lib/db";
import { sessionUserSelect } from "@/lib/session";

/** Sign-in for the Claude connector: a minimal OAuth 2.1 authorization server for exactly one client,
 * the hosted Claude apps. Requirements: https://claude.com/docs/connectors/building/authentication.
 * Claude is a public client with a fixed callback, so registration stores nothing and PKCE (S256)
 * protects the code. Every token belongs to one dashboard user and carries that user's permissions. */

export const CLAUDE_CLIENT_ID = "claude";
export const CLAUDE_CALLBACK = "https://claude.ai/api/mcp/auth_callback";
/** What the approval page grants today. Connections approved before it covered clients, accounts, reports
 * and ads keep their stored "followup" scope, so they gain nothing until the employee approves again. */
export const CONNECTOR_SCOPE = "dashboard";
/** Remembers the connection request while the employee signs in with Google. */
export const pendingConnectionCookie = "kaan_claude_connection";

const CODE_MS = 5 * 60_000;
const ACCESS_MS = 60 * 60_000;
const REFRESH_MS = 30 * 24 * 60 * 60_000;

export function appUrl(path = "") {
  return new URL(process.env.NEXTAUTH_URL || "http://localhost:3000").origin + path;
}
export const connectorUrl = () => appUrl("/api/mcp");

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
const later = (ms: number) => new Date(Date.now() + ms);
const isConnector = (resource: string | null) => !resource || resource.replace(/\/$/, "") === connectorUrl();

export type ConnectionRequest = { state: string | null; codeChallenge: string };

/** Null unless the request is a well-formed one from Claude. Callers must then show an error rather
 * than redirect, because the redirect target could not be trusted. */
export function parseConnectionRequest(params: URLSearchParams): ConnectionRequest | null {
  const codeChallenge = params.get("code_challenge") ?? "";
  const valid = params.get("response_type") === "code"
    && params.get("client_id") === CLAUDE_CLIENT_ID
    && params.get("redirect_uri") === CLAUDE_CALLBACK
    && params.get("code_challenge_method") === "S256"
    && /^[A-Za-z0-9_-]{43}$/.test(codeChallenge)
    && isConnector(params.get("resource"));
  return valid ? { state: params.get("state"), codeChallenge } : null;
}

/** The same request as a query string holding only the fields we understand. */
export function connectionQuery({ state, codeChallenge }: ConnectionRequest) {
  return new URLSearchParams({ response_type: "code", client_id: CLAUDE_CLIENT_ID, redirect_uri: CLAUDE_CALLBACK, code_challenge: codeChallenge, code_challenge_method: "S256", ...(state === null ? {} : { state }) }).toString();
}

export function callbackUrl(request: ConnectionRequest, result: { code: string } | { error: string }) {
  return `${CLAUDE_CALLBACK}?${new URLSearchParams({ ...result, ...(request.state === null ? {} : { state: request.state }) })}`;
}

export async function createConnectionCode(userId: string, { codeChallenge }: ConnectionRequest) {
  const code = secret();
  // Requests that were never finished, and connections unused for the whole refresh window.
  await db.claudeConnection.deleteMany({ where: { userId, OR: [{ refreshHash: null, codeExpiresAt: { lt: new Date() } }, { refreshExpiresAt: { lt: new Date() } }] } });
  await db.claudeConnection.create({ data: { userId, codeHash: hash(code), codeChallenge, codeExpiresAt: later(CODE_MS), scope: CONNECTOR_SCOPE } });
  return code;
}

type TokenResult = { ok: true; body: Record<string, unknown> } | { ok: false; error: "invalid_grant" | "invalid_client" | "invalid_target" | "unsupported_grant_type" };

function newTokens() {
  const access = secret();
  const refresh = secret();
  return {
    data: { accessHash: hash(access), accessExpiresAt: later(ACCESS_MS), refreshHash: hash(refresh), refreshExpiresAt: later(REFRESH_MS) },
    body: { access_token: access, token_type: "Bearer", expires_in: ACCESS_MS / 1000, refresh_token: refresh },
  };
}

/** Both grants match and replace the old secret in one conditional update, so each works only once. */
export async function exchangeToken(form: URLSearchParams): Promise<TokenResult> {
  if (form.get("client_id") !== CLAUDE_CLIENT_ID) return { ok: false, error: "invalid_client" };
  if (!isConnector(form.get("resource"))) return { ok: false, error: "invalid_target" };
  const now = new Date();
  const tokens = newTokens();
  if (form.get("grant_type") === "authorization_code") {
    if (form.get("redirect_uri") !== CLAUDE_CALLBACK) return { ok: false, error: "invalid_grant" };
    const codeChallenge = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url");
    const { count } = await db.claudeConnection.updateMany({ where: { codeHash: hash(form.get("code") ?? ""), codeChallenge, codeExpiresAt: { gt: now } }, data: { ...tokens.data, codeHash: null } });
    return count ? { ok: true, body: { ...tokens.body, scope: CONNECTOR_SCOPE } } : { ok: false, error: "invalid_grant" };
  }
  if (form.get("grant_type") === "refresh_token") {
    const refreshHash = hash(form.get("refresh_token") ?? "");
    const { count } = await db.claudeConnection.updateMany({ where: { refreshHash, refreshExpiresAt: { gt: now } }, data: { ...tokens.data, previousRefreshHash: refreshHash } });
    if (count) return { ok: true, body: tokens.body };
    // A replaced token coming back means two holders: end the connection and let the employee reconnect.
    await db.claudeConnection.deleteMany({ where: { previousRefreshHash: refreshHash } });
    return { ok: false, error: "invalid_grant" };
  }
  return { ok: false, error: "unsupported_grant_type" };
}

/** The dashboard user behind a connector request, with their permissions as they are now. */
export async function connectorUser(authorization: string | null) {
  const token = authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return null;
  const connection = await db.claudeConnection.findUnique({ where: { accessHash: hash(token) }, select: { accessExpiresAt: true, scope: true, user: { select: sessionUserSelect } } });
  return connection?.accessExpiresAt && connection.accessExpiresAt > new Date() ? { ...connection.user, fullAccess: connection.scope === CONNECTOR_SCOPE } : null;
}
export type ConnectorUser = NonNullable<Awaited<ReturnType<typeof connectorUser>>>;
