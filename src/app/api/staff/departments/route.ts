import { NextResponse } from "next/server";
import { isStaffRequest } from "@/lib/auth";
import { sql } from "@/lib/db";
import { asInt, asText, newId } from "@/lib/staff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = asText(body?.name, 40);
  if (!name) return NextResponse.json({ error: "診療科名を入力してください。" }, { status: 400 });
  const id = newId("dept");
  const max = await sql<{ n: number }>("select coalesce(max(sort_order), 0) as n from departments");
  await sql("insert into departments (id, name, sort_order) values ($1, $2, $3)", [
    id,
    name,
    asInt(body?.sortOrder, Number(max[0]?.n ?? 0) + 1),
  ]);
  return NextResponse.json({ id });
}
