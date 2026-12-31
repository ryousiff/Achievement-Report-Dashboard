import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/access";
import { createGoogleAuthorizationUrl } from "@/lib/google";

export async function GET(request: NextRequest) {
  const user = await requireFeature(request, "export_report");
  // Opened as a page, not by a script: a signed-out person needs the sign-in screen, not JSON.
  if (!user) return NextResponse.redirect(new URL("/?google=error&reason=signed-out", process.env.NEXTAUTH_URL || "http://localhost:3000"));
  try {
    const url = createGoogleAuthorizationUrl(user.id);
    return NextResponse.redirect(url);
  } catch {
    return NextResponse.json({ error: "Google OAuth is not configured." }, { status: 503 });
  }
}
