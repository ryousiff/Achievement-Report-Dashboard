import { NextRequest } from "next/server";

/** Lets the Claude connector run the dashboard's own API routes as the employee who connected it, so
 * both share one set of rules. The user is tied to the request object in memory: nothing sent over the
 * network can set it. */
const actingUsers = new WeakMap<object, unknown>();

export const actingUser = <User>(request: object) => actingUsers.get(request) as User | undefined;

type Params = Record<string, string>;
type Handler<P extends Params> = (request: NextRequest, context: { params: Promise<P> }) => Promise<Response>;
type Call<P extends Params> = { method?: string; params?: P; query?: Record<string, string | undefined>; body?: unknown };

export async function callRoute<P extends Params>(user: object, handler: Handler<P>, { method = "GET", params, query = {}, body }: Call<P> = {}) {
  const url = new URL("http://dashboard.internal/");
  for (const [key, value] of Object.entries(query)) if (value !== undefined) url.searchParams.set(key, value);
  const request = new NextRequest(url, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  actingUsers.set(request, user);
  const response = await handler(request, { params: Promise.resolve(params ?? ({} as P)) });
  return { ok: response.ok, status: response.status, data: await response.json() as Record<string, unknown> };
}
