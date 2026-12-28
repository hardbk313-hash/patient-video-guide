import { NextResponse } from "next/server";
import { isStaffRequest } from "@/lib/auth";
import { sql } from "@/lib/db";
import { asBool, asInt, asText, newId, requireExisting } from "@/lib/staff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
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
  const id = newId("faq");
  await sql(
    `insert into faqs (id, department_id, question, answer, sort_order, published)
     values ($1, $2, $3, $4, $5, $6)`,
    [id, departmentId, question, answer, asInt(body?.sortOrder, 0), asBool(body?.published)],
  );
  return NextResponse.json({ id });
}
