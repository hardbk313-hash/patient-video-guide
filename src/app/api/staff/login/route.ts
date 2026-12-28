import { NextResponse } from "next/server";
import {
  clearStaffCookieHeader,
  createStaffSession,
  loginAllowed,
  passwordMatches,
  requestIsSecure,
  staffAuthReady,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await staffAuthReady())) {
    return NextResponse.json(
      { error: "職員用パスワードがまだ設定されていません。設定が終わるまで、この画面は使えません。" },
      { status: 503 },
    );
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!loginAllowed(ip)) {
    return NextResponse.json({ error: "しばらくしてから、もう一度お試しください。" }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { password?: string } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!(await passwordMatches(password))) {
    return NextResponse.json({ error: "パスワードが違います。" }, { status: 401 });
  }
  const token = await createStaffSession();
  const response = NextResponse.json({ ok: true, token });
  response.headers.set("Set-Cookie", clearStaffCookieHeader(requestIsSecure(request)));
  return response;
}
