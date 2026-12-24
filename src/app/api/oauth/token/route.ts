import { NextRequest, NextResponse } from "next/server";
import { exchangeToken } from "@/lib/claude-oauth";

export async function POST(request: NextRequest) {
  const result = await exchangeToken(new URLSearchParams(await request.text()));
  return NextResponse.json(result.ok ? result.body : { error: result.error }, { status: result.ok ? 200 : result.error === "invalid_client" ? 401 : 400, headers: { "Cache-Control": "no-store" } });
}
