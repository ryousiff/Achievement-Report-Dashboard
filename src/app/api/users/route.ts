import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/access";
import { emailValue } from "@/lib/auth-input";
import { hashPassword } from "@/lib/passwords";
import { requiredText } from "@/lib/validators";

const validRoles: Role[] = [Role.ADMIN, Role.EDITOR, Role.VIEWER];
const userFields = { id: true, email: true, name: true, role: true, canManageAgreements: true } as const;
const adminOnly = () => NextResponse.json({ error: "هذا التغيير للمدير فقط." }, { status: 403 });

export async function GET(request: NextRequest) {
  const user = await requireFeature(request, "manage_users");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const users = await db.user.findMany({ select: { ...userFields, createdAt: true, _count: { select: { claudeConnections: { where: { refreshExpiresAt: { gt: new Date() } } } } } }, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ users: users.map(({ _count, ...entry }) => ({ ...entry, claudeConnected: _count.claudeConnections > 0 })) });
}

export async function POST(request: NextRequest) {
  const user = await requireFeature(request, "manage_users");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json() as Record<string, unknown>;
    const email = emailValue(body.email);
    const name = requiredText(body.name, "name");
    const role = validRoles.includes(body.role as Role) ? (body.role as Role) : Role.EDITOR;
    // Otherwise anyone could give themselves the agreements permission through a new admin account.
    if (role === Role.ADMIN && user.role !== Role.ADMIN) return adminOnly();
    const password = typeof body.password === "string" && body.password.length >= 8 ? body.password : undefined;
    if (!password) return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
    const newUser = await db.user.create({
      data: { email, name, role, passwordHash: await hashPassword(password) },
      select: { ...userFields, createdAt: true },
    });
    return NextResponse.json({ user: newUser }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid request." }, { status: 400 });
  }
}

/** Changes a user's role and/or their permission to manage client agreements. */
export async function PATCH(request: NextRequest) {
  const user = await requireFeature(request, "manage_users");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json() as Record<string, unknown>;
    const id = requiredText(body.id, "id", 64);
    const role = validRoles.includes(body.role as Role) ? (body.role as Role) : undefined;
    const canManageAgreements = typeof body.canManageAgreements === "boolean" ? body.canManageAgreements : undefined;
    if (!role && canManageAgreements === undefined) return NextResponse.json({ error: "A valid role is required." }, { status: 400 });
    const target = await db.user.findUnique({ where: { id }, select: { role: true } });
    if (!target) return NextResponse.json({ error: "User not found." }, { status: 404 });
    const touchesAdmin = role !== undefined && role !== target.role && (role === Role.ADMIN || target.role === Role.ADMIN);
    if ((touchesAdmin || canManageAgreements !== undefined) && user.role !== Role.ADMIN) return adminOnly();
    // Without an admin, nobody could give these permissions again.
    if (touchesAdmin && target.role === Role.ADMIN && (await db.user.count({ where: { role: Role.ADMIN } })) === 1) return NextResponse.json({ error: "لازم يبقى مدير واحد على الأقل." }, { status: 400 });
    const updated = await db.user.update({ where: { id }, data: { role, canManageAgreements }, select: userFields });
    return NextResponse.json({ user: updated });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid request." }, { status: 400 });
  }
}

/** Disconnects every Claude account a user linked, for someone who leaves or loses a device. */
export async function DELETE(request: NextRequest) {
  const user = await requireFeature(request, "manage_users");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  if (typeof body?.id !== "string") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  if (body.id !== user.id && user.role !== Role.ADMIN) return adminOnly();
  await db.claudeConnection.deleteMany({ where: { userId: body.id } });
  return NextResponse.json({ ok: true });
}
