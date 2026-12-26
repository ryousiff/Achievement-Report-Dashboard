import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ session: vi.fn(), user: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn(), count: vi.fn() }, claudeConnection: { deleteMany: vi.fn() } }));
vi.mock("@/lib/session", () => ({ getSessionUser: mocks.session }));
vi.mock("@/lib/db", () => ({ db: { user: mocks.user, claudeConnection: mocks.claudeConnection } }));

import { DELETE, PATCH, POST } from "./route";

const send = (method: string, body: unknown) => new NextRequest("http://localhost/api/users", { method, body: JSON.stringify(body) });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ id: "me", role: "EDITOR" });
  mocks.user.findUnique.mockResolvedValue({ role: "EDITOR" });
  mocks.user.update.mockResolvedValue({});
});

describe("permissions only an admin can give", () => {
  it("stops an employee from raising themselves, directly or through a new account", async () => {
    expect((await PATCH(send("PATCH", { id: "me", canManageAgreements: true }))).status).toBe(403);
    expect((await PATCH(send("PATCH", { id: "me", role: "ADMIN" }))).status).toBe(403);
    expect((await POST(send("POST", { name: "n", email: "n@example.com", password: "long-enough", role: "ADMIN" }))).status).toBe(403);
    mocks.user.findUnique.mockResolvedValue({ role: "ADMIN" });
    expect((await PATCH(send("PATCH", { id: "boss", role: "EDITOR" }))).status).toBe(403);
    expect((await DELETE(send("DELETE", { id: "other" }))).status).toBe(403);
    expect(mocks.user.update).not.toHaveBeenCalled();
    expect(mocks.user.create).not.toHaveBeenCalled();
    expect(mocks.claudeConnection.deleteMany).not.toHaveBeenCalled();
  });

  it("still lets employees change the other roles and disconnect their own Claude", async () => {
    expect((await PATCH(send("PATCH", { id: "x", role: "VIEWER" }))).status).toBe(200);
    expect((await DELETE(send("DELETE", { id: "me" }))).status).toBe(200);
  });

  it("lets an admin give the agreements permission but keeps one admin", async () => {
    mocks.session.mockResolvedValue({ id: "boss", role: "ADMIN" });
    expect((await PATCH(send("PATCH", { id: "hr", canManageAgreements: true }))).status).toBe(200);
    mocks.user.findUnique.mockResolvedValue({ role: "ADMIN" });
    mocks.user.count.mockResolvedValue(1);
    expect((await PATCH(send("PATCH", { id: "boss", role: "EDITOR" }))).status).toBe(400);
  });
});
