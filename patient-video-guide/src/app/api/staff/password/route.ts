import { NextResponse } from "next/server";
import { isStaffRequest, passwordMatches, saveStaffPassword } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  } | null;
  const currentPassword = typeof body?.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";
  const confirmPassword = typeof body?.confirmPassword === "string" ? body.confirmPassword : "";
  if (!currentPassword || !newPassword || !confirmPassword) {
    return NextResponse.json({ error: "現在のパスワードと新しいパスワードを入力してください。" }, { status: 400 });
  }
  if (!(await passwordMatches(currentPassword))) {
    return NextResponse.json({ error: "現在のパスワードが違います。" }, { status: 401 });
  }
  if (newPassword.length < 8) {
    return NextResponse.json({ error: "新しいパスワードは8文字以上にしてください。" }, { status: 400 });
  }
  if (newPassword !== confirmPassword) {
    return NextResponse.json({ error: "新しいパスワードと確認用の入力が一致しません。" }, { status: 400 });
  }
  if (newPassword === currentPassword) {
    return NextResponse.json({ error: "新しいパスワードは、現在のパスワードと違うものにしてください。" }, { status: 400 });
  }
  await saveStaffPassword(newPassword);
  return NextResponse.json({ ok: true });
}
