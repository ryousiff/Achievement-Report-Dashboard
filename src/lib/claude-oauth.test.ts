import { createHash } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const claudeConnection = vi.hoisted(() => ({ updateMany: vi.fn(), deleteMany: vi.fn(), findUnique: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { claudeConnection } }));

import { callbackUrl, CLAUDE_CALLBACK, connectionQuery, connectorUser, exchangeToken, parseConnectionRequest } from "@/lib/claude-oauth";

const sha = (value: string, encoding: "hex" | "base64url") => createHash("sha256").update(value).digest(encoding);
const challenge = sha("verifier", "base64url");
const request = (change: Record<string, string> = {}) => new URLSearchParams({ response_type: "code", client_id: "claude", redirect_uri: CLAUDE_CALLBACK, code_challenge: challenge, code_challenge_method: "S256", state: "s 1", resource: "http://localhost:3000/api/mcp", ...change });

beforeEach(() => {
  vi.stubEnv("NEXTAUTH_URL", "http://localhost:3000");
  Object.values(claudeConnection).forEach((mock) => mock.mockReset());
});

describe("parseConnectionRequest", () => {
  it("accepts Claude's request and rebuilds it from known fields only", () => {
    const parsed = parseConnectionRequest(request({ extra: "x" }))!;
    expect(parsed).toEqual({ state: "s 1", codeChallenge: challenge });
    expect(parseConnectionRequest(new URLSearchParams(connectionQuery(parsed)))).toEqual(parsed);
    expect(connectionQuery(parsed)).not.toContain("extra");
    expect(callbackUrl(parsed, { code: "c" })).toBe(`${CLAUDE_CALLBACK}?code=c&state=s+1`);
  });

  it.each<Record<string, string>>([
    { redirect_uri: "https://evil.example/callback" },
    { redirect_uri: `${CLAUDE_CALLBACK}/../x` },
    { client_id: "other" },
    { code_challenge_method: "plain" },
    { code_challenge: "" },
    { response_type: "token" },
    { resource: "https://other.example/api/mcp" },
  ])("rejects %o", (change) => {
    expect(parseConnectionRequest(request(change))).toBeNull();
  });
});

describe("exchangeToken", () => {
  const form = (fields: Record<string, string>) => new URLSearchParams({ client_id: "claude", ...fields });

  it("matches the code together with its PKCE verifier and stores only hashes", async () => {
    claudeConnection.updateMany.mockResolvedValue({ count: 1 });
    const result = await exchangeToken(form({ grant_type: "authorization_code", code: "code", code_verifier: "verifier", redirect_uri: CLAUDE_CALLBACK }));
    const { where, data } = claudeConnection.updateMany.mock.calls[0][0];
    expect(where).toMatchObject({ codeHash: sha("code", "hex"), codeChallenge: challenge });
    expect(data.codeHash).toBeNull();
    if (!result.ok) throw new Error("expected tokens");
    expect(data.accessHash).toBe(sha(result.body.access_token as string, "hex"));
    expect(data.refreshHash).toBe(sha(result.body.refresh_token as string, "hex"));
  });

  it("ends the connection when a replaced refresh token is used again", async () => {
    claudeConnection.updateMany.mockResolvedValue({ count: 0 });
    expect(await exchangeToken(form({ grant_type: "refresh_token", refresh_token: "old" }))).toEqual({ ok: false, error: "invalid_grant" });
    expect(claudeConnection.deleteMany).toHaveBeenCalledWith({ where: { previousRefreshHash: sha("old", "hex") } });
  });

  it("refuses other clients and grants", async () => {
    expect(await exchangeToken(new URLSearchParams({ client_id: "x", grant_type: "refresh_token" }))).toEqual({ ok: false, error: "invalid_client" });
    expect(await exchangeToken(form({ grant_type: "client_credentials" }))).toEqual({ ok: false, error: "unsupported_grant_type" });
    expect(claudeConnection.updateMany).not.toHaveBeenCalled();
  });
});

describe("connectorUser", () => {
  it("needs an unexpired bearer token", async () => {
    const user = { id: "u", role: "EDITOR", canManageAgreements: false };
    expect(await connectorUser(null)).toBeNull();
    claudeConnection.findUnique.mockResolvedValue({ accessExpiresAt: new Date(Date.now() - 1000), user });
    expect(await connectorUser("Bearer t")).toBeNull();
    claudeConnection.findUnique.mockResolvedValue({ accessExpiresAt: new Date(Date.now() + 60_000), user });
    expect(await connectorUser("Bearer t")).toEqual({ ...user, fullAccess: false });
    claudeConnection.findUnique.mockResolvedValue({ accessExpiresAt: new Date(Date.now() + 60_000), scope: "dashboard", user });
    expect(await connectorUser("Bearer t")).toEqual({ ...user, fullAccess: true });
  });
});
