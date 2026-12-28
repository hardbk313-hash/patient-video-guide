import { NextResponse } from "next/server";
import { clearStaffCookieHeader, readBearerToken, requestIsSecure, revokeStaffSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await revokeStaffSession(readBearerToken(request));
  const response = NextResponse.json({ ok: true });
  response.headers.set("Set-Cookie", clearStaffCookieHeader(requestIsSecure(request)));
  return response;
}
