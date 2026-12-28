import { NextResponse } from "next/server";
import { loadCatalog } from "@/lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const catalog = await loadCatalog(false);
    return NextResponse.json(catalog, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "catalog failed";
    console.error("catalog failed:", message);
    return NextResponse.json({ error: "catalog" }, { status: 500 });
  }
}
