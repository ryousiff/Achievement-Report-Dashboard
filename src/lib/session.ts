import { createHash, randomBytes } from "crypto";
import type { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { actingUser } from "@/lib/acting-user";
import { db } from "@/lib/db";

export const sessionCookieName = "kaan_session";
const sessionDurationMs = 1000 * 60 * 60 * 12;

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, durationMs = sessionDurationMs) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + durationMs);
  await db.session.create({ data: { userId, tokenHash: tokenHash(token), expiresAt } });
  return { token, expiresAt };
}

export function setSessionCookie(response: NextResponse, token: string, expiresAt: Date) {
  response.cookies.set(sessionCookieName, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", expires: expiresAt, path: "/" });
}

export const sessionUserSelect = { id: true, email: true, name: true, role: true, canManageAgreements: true, googleRefreshToken: true } as const;
type SessionUser = { id: string; email: string; name: string | null; role: Role; canManageAgreements: boolean; googleRefreshToken: string | null; googleConnected: boolean };

export async function getSessionUser(request: { cookies: { get(name: string): { value: string } | undefined } }): Promise<SessionUser | null> {
  const acting = actingUser<Omit<SessionUser, "googleConnected">>(request);
  if (acting) return { ...acting, googleConnected: Boolean(acting.googleRefreshToken) };
  const token = request.cookies.get(sessionCookieName)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: { select: sessionUserSelect } } });
  if (!session || session.expiresAt <= new Date()) {
    if (session) await db.session.delete({ where: { id: session.id } });
    return null;
  }
  return { ...session.user, googleConnected: Boolean(session.user.googleRefreshToken) };
}

export const endSession = (token: string) => db.session.deleteMany({ where: { tokenHash: tokenHash(token) } });

export async function clearSession(request: NextRequest, response: NextResponse) {
  const token = request.cookies.get(sessionCookieName)?.value;
  if (token) await endSession(token);
  response.cookies.set(sessionCookieName, "", { httpOnly: true, expires: new Date(0), path: "/" });
}
