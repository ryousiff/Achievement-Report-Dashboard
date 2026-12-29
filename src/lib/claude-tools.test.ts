import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  client: { findUnique: vi.fn(), delete: vi.fn() },
  report: { findFirst: vi.fn(), update: vi.fn() },
  socialConnection: { findMany: vi.fn(), deleteMany: vi.fn() },
  metaAccount: { findMany: vi.fn() },
  session: { findUnique: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/pdf", () => ({ pdfAvailable: () => true }));

import { callRoute } from "@/lib/acting-user";
import type { ConnectorUser } from "@/lib/claude-oauth";
import { createClaudeServer } from "@/lib/claude-tools";
import { getSessionUser } from "@/lib/session";

const user = { id: "u1", email: "u@example.com", name: "U", role: "EDITOR", canManageAgreements: false, googleRefreshToken: null, fullAccess: true } as ConnectorUser;
async function connect(as: ConnectorUser) {
  const [near, far] = InMemoryTransport.createLinkedPair();
  await createClaudeServer(as).connect(far);
  const client = new Client({ name: "test", version: "1" });
  await client.connect(near);
  return client;
}

beforeEach(() => vi.clearAllMocks());

describe("acting as the connected employee", () => {
  it("reaches a route only through callRoute, never through request data", async () => {
    const route = async (request: NextRequest) => NextResponse.json({ id: (await getSessionUser(request))?.id ?? null });
    expect((await callRoute(user, route)).data).toEqual({ id: "u1" });
    expect(await (await route(new NextRequest("http://x/", { headers: { "x-user": "u1", "x-acting-user": "u1" } }))).json()).toEqual({ id: null });
  });
});

describe("connector tools", () => {
  it("keeps connections approved for follow-up only to the follow-up tools", async () => {
    const names = async (as: ConnectorUser) => (await (await connect(as)).listTools()).tools.map((tool) => tool.name);
    expect(await names({ ...user, fullAccess: false })).toEqual(["list_clients", "get_client_followup", "mark_item_delivered", "set_item_note", "create_agreement", "update_agreement"]);
    expect(await names(user)).toEqual(expect.arrayContaining(["list_clients", "update_report", "get_client_ads", "set_client_accounts"]));
  });

  it("does not delete a client whose name does not match", async () => {
    db.client.findUnique.mockResolvedValue({ name: "Client A" });
    const result = await (await connect(user)).callTool({ name: "delete_client_forever", arguments: { clientId: "c1", clientName: "Client B" } });
    expect(result.isError).toBe(true);
    expect(db.client.delete).not.toHaveBeenCalled();
  });

  it("does not unlink an account, and lose its history, without a confirmed yes", async () => {
    db.socialConnection.findMany.mockResolvedValue([{ platform: "INSTAGRAM", externalAccountId: "1", displayName: "a", _count: { posts: 12 } }]);
    db.metaAccount.findMany.mockResolvedValue([]);
    const result = await (await connect(user)).callTool({ name: "set_client_accounts", arguments: { clientId: "c1", accountIds: [] } });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain("12");
    expect(db.socialConnection.deleteMany).not.toHaveBeenCalled();
  });

  it("gives a PDF link without changing the report", async () => {
    db.report.findFirst.mockResolvedValue({ id: "r1", title: "R", status: "DRAFT", updatedAt: new Date(), blocks: [], client: { id: "c1", name: "A" } });
    const result = await (await connect(user)).callTool({ name: "get_report_pdf", arguments: { reportId: "r1", orientation: "portrait" } });
    expect(JSON.stringify(result.content)).toContain("/api/reports/r1/pdf?orientation=portrait");
    expect(db.report.update).not.toHaveBeenCalled();
  });

  it.each(["APPROVED", "EXPORTED"])("does not change an %s report", async (status) => {
    const updatedAt = new Date();
    db.report.findFirst.mockResolvedValue({ id: "r1", title: "R", status, updatedAt, blocks: [], client: { id: "c1", name: "A" } });
    const result = await (await connect(user)).callTool({ name: "update_report", arguments: { reportId: "r1", version: updatedAt.toISOString(), title: "New" } });
    expect(result.isError).toBe(true);
    expect(db.report.update).not.toHaveBeenCalled();
  });
});
