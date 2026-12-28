import { NextResponse } from "next/server";
import { isStaffRequest } from "@/lib/auth";
import { sql } from "@/lib/db";
import { asBool, asInt, asMediaKind, asText, cleanUrl, newId, requireExisting } from "@/lib/staff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function mediaExists(id: string | null): Promise<boolean> {
  if (!id) return false;
  const rows = await sql<{ id: string }>("select id from media_files where id = $1", [id]);
  return rows.length > 0;
}

export async function POST(request: Request) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "入力内容を確認してください。" }, { status: 400 });
  const title = asText(body.title, 120);
  const categoryId = asText(body.categoryId, 80);
  const departmentId = asText(body.departmentId, 80);
  if (!title || !(await requireExisting("categories", categoryId)) || !(await requireExisting("departments", departmentId))) {
    return NextResponse.json({ error: "タイトル、カテゴリ、診療科を確認してください。" }, { status: 400 });
  }
  const videoKind = asMediaKind(body.videoKind);
  const pdfKind = asMediaKind(body.pdfKind);
  const videoFileId = asText(body.videoFileId, 80) || null;
  const pdfFileId = asText(body.pdfFileId, 80) || null;
  const videoUrl = videoKind === "url" ? cleanUrl(body.videoUrl) : null;
  const pdfUrl = pdfKind === "url" ? cleanUrl(body.pdfUrl) : null;
  if (videoKind === "url" && !videoUrl) {
    return NextResponse.json({ error: "動画のURLは http または https で入力してください。" }, { status: 400 });
  }
  if (pdfKind === "url" && !pdfUrl) {
    return NextResponse.json({ error: "PDFのURLは http または https で入力してください。" }, { status: 400 });
  }
  if (videoKind === "upload" && !(await mediaExists(videoFileId))) {
    return NextResponse.json({ error: "動画ファイルをアップロードしてください。" }, { status: 400 });
  }
  if (pdfKind === "upload" && !(await mediaExists(pdfFileId))) {
    return NextResponse.json({ error: "PDFファイルをアップロードしてください。" }, { status: 400 });
  }
  const id = newId("item");
  await sql(
    `insert into contents (
      id, category_id, department_id, title, description, sort_order, published,
      video_kind, video_file_id, video_url, pdf_kind, pdf_file_id, pdf_url
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      id,
      categoryId,
      departmentId,
      title,
      asText(body.description, 500),
      asInt(body.sortOrder, 0),
      asBool(body.published),
      videoKind,
      videoKind === "upload" ? videoFileId : null,
      videoUrl,
      pdfKind,
      pdfKind === "upload" ? pdfFileId : null,
      pdfUrl,
    ],
  );
  return NextResponse.json({ id });
}
