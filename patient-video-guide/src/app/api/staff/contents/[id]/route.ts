import { NextResponse } from "next/server";
import { isStaffRequest } from "@/lib/auth";
import { sql } from "@/lib/db";
import { asBool, asInt, asMediaKind, asText, cleanUrl, requireExisting } from "@/lib/staff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function mediaExists(id: string | null): Promise<boolean> {
  if (!id) return false;
  const rows = await sql<{ id: string }>("select id from media_files where id = $1", [id]);
  return rows.length > 0;
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const { id } = await context.params;
  if (!(await requireExisting("contents", id))) {
    return NextResponse.json({ error: "資料が見つかりません。" }, { status: 404 });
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
  await sql(
    `update contents set
      category_id=$2, department_id=$3, title=$4, description=$5, sort_order=$6, published=$7,
      video_kind=$8, video_file_id=$9, video_url=$10, pdf_kind=$11, pdf_file_id=$12, pdf_url=$13,
      updated_at=now()
     where id=$1`,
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
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const { id } = await context.params;
  await sql("delete from contents where id = $1", [id]);
  return NextResponse.json({ ok: true });
}
