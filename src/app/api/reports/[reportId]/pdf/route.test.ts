import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ report: { findFirst: vi.fn() }, session: { create: vi.fn(), deleteMany: vi.fn() } }));
const requireFeature = vi.hoisted(() => vi.fn());
const browser = vi.hoisted(() => ({ newPage: vi.fn(), setCookie: vi.fn(), close: vi.fn(async () => undefined) }));
const launch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/access", () => ({ requireFeature }));
vi.mock("node:fs", async (original) => ({ ...(await original<typeof import("node:fs")>()), existsSync: () => true }));
vi.mock("puppeteer-core", () => ({ launch }));

import { GET } from "./route";

const open = () => GET(new NextRequest("http://x/api/reports/r1/pdf"), { params: Promise.resolve({ reportId: "r1" }) });

beforeEach(() => {
  vi.clearAllMocks();
  launch.mockResolvedValue(browser);
  requireFeature.mockResolvedValue({ id: "u1" });
  db.report.findFirst.mockResolvedValue({ id: "r1" });
});

describe("GET /api/reports/:reportId/pdf", () => {
  it("makes no file for someone who is not signed in", async () => {
    requireFeature.mockResolvedValue(null);
    expect((await open()).status).toBe(401);
    expect(launch).not.toHaveBeenCalled();
  });

  it("closes the browser and ends its session when printing fails", async () => {
    browser.newPage.mockRejectedValue(new Error("crashed"));
    expect((await open()).status).toBe(500);
    expect(browser.close).toHaveBeenCalled();
    expect(db.session.deleteMany).toHaveBeenCalledWith({ where: { tokenHash: db.session.create.mock.calls[0][0].data.tokenHash } });
  });
});
