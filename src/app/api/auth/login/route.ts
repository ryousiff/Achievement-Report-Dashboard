import { NextRequest, NextResponse } from "next/server";
import { emailValue, passwordValue } from "@/lib/auth-input";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/passwords";
import { createSession, setSessionCookie } from "@/lib/session";
import { canManageAgreements, roleFeatures } from "@/lib/access";

export async function POST(request: NextRequest) {
  let email: string, password: string;
  try {
    const body = await request.json() as Record<string, unknown>;
    email = emailValue(body.email);
    password = passwordValue(body.password);
  } catch {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }
  try {
    const user = await db.user.findUnique({ where: { email } });
    if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    const { token, expiresAt } = await createSession(user.id);
    const response = NextResponse.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role, canManageAgreements: canManageAgreements(user), features: roleFeatures[user.role] ?? [] } });
    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (error) {
    // A server problem must not read as a wrong password.
    console.error("SIGN-IN ERROR:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "تعذر الاتصال بقاعدة البيانات. حاولي مرة أخرى بعد قليل." }, { status: 503 });
  }
}
