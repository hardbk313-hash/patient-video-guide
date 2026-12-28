import { NextResponse } from "next/server";
import { isStaffRequest } from "@/lib/auth";
import { sql } from "@/lib/db";
import { asText } from "@/lib/staff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TABLES = {
  departments: "departments",
  categories: "categories",
  faqs: "faqs",
  contents: "contents",
} as const;

export async function POST(request: Request) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as { kind?: string; ids?: unknown } | null;
  const kind = body?.kind;
  if (!kind || !(kind in TABLES) || !Array.isArray(body?.ids)) {
    return NextResponse.json({ error: "並び順を確認してください。" }, { status: 400 });
  }
  const table = TABLES[kind as keyof typeof TABLES];
  const ids = body.ids.map((id) => asText(id, 80)).filter(Boolean);
  for (let i = 0; i < ids.length; i += 1) {
    await sql(`update ${table} set sort_order = $2 where id = $1`, [ids[i], i + 1]);
  }
  return NextResponse.json({ ok: true });
}
