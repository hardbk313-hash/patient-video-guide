import { NextResponse } from "next/server";
import { isStaffRequest } from "@/lib/auth";
import { loadCatalog } from "@/lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  return NextResponse.json(await loadCatalog(true));
}
