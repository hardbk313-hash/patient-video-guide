import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ensureSeedMedia } from "@/lib/seed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSeedMedia();
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    return NextResponse.json({ error: "見つかりません" }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as { visitId?: string } | null;
  const visitId = typeof body?.visitId === "string" ? body.visitId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(visitId)) {
    return NextResponse.json({ error: "視聴の記録ができませんでした。" }, { status: 400 });
  }

  const published = await sql<{ id: string; view_count: number }>(
    "select id, view_count from contents where id = $1 and published = true",
    [id],
  );
  if (!published[0]) return NextResponse.json({ error: "見つかりません" }, { status: 404 });

  const inserted = await sql<{ item_id: string }>(
    `insert into content_view_visits (item_id, visit_id)
     values ($1, $2)
     on conflict (item_id, visit_id) do nothing
     returning item_id`,
    [id, visitId],
  );
  if (inserted[0]) {
    const rows = await sql<{ view_count: number }>(
      `update contents
       set view_count = view_count + 1
       where id = $1 and published = true
       returning view_count`,
      [id],
    );
    return NextResponse.json({ viewCount: Number(rows[0]?.view_count ?? published[0].view_count) });
  }
  const current = await sql<{ view_count: number }>("select view_count from contents where id = $1", [id]);
  return NextResponse.json({ viewCount: Number(current[0]?.view_count ?? published[0].view_count), duplicate: true });
}
