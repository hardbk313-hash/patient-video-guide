import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  await sql("select 1 as ok");
  return NextResponse.json({ ok: true });
}
