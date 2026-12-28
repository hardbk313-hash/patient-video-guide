import { NextResponse } from "next/server";
import { isStaffRequest } from "@/lib/auth";
import { sql } from "@/lib/db";
import { asBool, asInt, asText, requireExisting } from "@/lib/staff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const { id } = await context.params;
  if (!(await requireExisting("faqs", id))) {
    return NextResponse.json({ error: "質問が見つかりません。" }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const question = asText(body?.question, 200);
  const answer = asText(body?.answer, 2000);
  if (!question || !answer) {
    return NextResponse.json({ error: "質問と答えを入力してください。" }, { status: 400 });
  }
  const departmentId = asText(body?.departmentId, 80) || null;
  if (departmentId && !(await requireExisting("departments", departmentId))) {
    return NextResponse.json({ error: "診療科を確認してください。" }, { status: 400 });
  }
  await sql(
    `update faqs set department_id=$2, question=$3, answer=$4, sort_order=$5, published=$6 where id=$1`,
    [id, departmentId, question, answer, asInt(body?.sortOrder, 0), asBool(body?.published)],
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const { id } = await context.params;
  await sql("delete from faqs where id = $1", [id]);
  return NextResponse.json({ ok: true });
}
