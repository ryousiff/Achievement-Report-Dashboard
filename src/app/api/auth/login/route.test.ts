import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const db = vi.hoisted(() => ({ user: { findUnique: vi.fn() } }));
vi.mock("@/lib/db", () => ({ db }));

const signIn = () => POST(new NextRequest("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: "a@kaan.test", password: "long-enough-password" }) }));

describe("POST /api/auth/login", () => {
  beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => undefined));

  it("says the password is wrong only when it is", async () => {
    db.user.findUnique.mockResolvedValue(null);
    expect((await signIn()).status).toBe(401);
  });

  it("does not blame the password when the database is busy", async () => {
    db.user.findUnique.mockRejectedValue(new Error("Timed out fetching a new connection from the connection pool."));
    expect((await signIn()).status).toBe(503);
  });
});
