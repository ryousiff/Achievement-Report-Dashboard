import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { appUrl, connectorUser } from "@/lib/claude-oauth";
import { createClaudeServer } from "@/lib/claude-tools";

const signInRequired = () => Response.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": `Bearer resource_metadata="${appUrl("/.well-known/oauth-protected-resource/api/mcp")}"` } });

/** The address employees' Claude connects to. Stateless: each request stands alone. */
export async function POST(request: Request) {
  const user = await connectorUser(request.headers.get("authorization"));
  if (!user) return signInRequired();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await createClaudeServer(user).connect(transport);
  return transport.handleRequest(request);
}

/** No stream to open; only tells an unconnected client to sign in. */
export async function GET(request: Request) {
  if (!(await connectorUser(request.headers.get("authorization")))) return signInRequired();
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
