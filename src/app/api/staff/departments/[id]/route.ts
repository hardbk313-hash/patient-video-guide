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
  if (!name) return NextResponse.json({ error: "診療科名を入力してください。" }, { status: 400 });
  await sql("update departments set name = $2, sort_order = $3 where id = $1", [
    id,
    name,
    asInt(body?.sortOrder, 0),
  ]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const { id } = await context.params;
  const used = await sql<{ n: string }>(
    "select count(*)::text as n from contents where department_id = $1",
    [id],
  );
  if (Number(used[0]?.n ?? 0) > 0) {
    return NextResponse.json({ error: "この診療科の資料があるため削除できません。先に資料を移すか削除してください。" }, { status: 409 });
  }
  await sql("update faqs set department_id = null where department_id = $1", [id]);
  await sql("delete from departments where id = $1", [id]);
  return NextResponse.json({ ok: true });
}
