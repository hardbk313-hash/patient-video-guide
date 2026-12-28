import { NextResponse } from "next/server";
import { isStaffRequest } from "@/lib/auth";
import { sql } from "@/lib/db";
import { asInt, asText } from "@/lib/staff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = asText(body?.name, 40);
  if (!name) return NextResponse.json({ error: "カテゴリ名を入力してください。" }, { status: 400 });
  await sql("update categories set name = $2, sort_order = $3 where id = $1", [
    id,
    name,
    asInt(body?.sortOrder, 0),
  ]);
  return NextResponse.json({ ok: true });
}
