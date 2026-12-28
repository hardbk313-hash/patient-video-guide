import { NextResponse } from "next/server";
import { isStaffRequest } from "@/lib/auth";
import { sql } from "@/lib/db";
import { saveUpload } from "@/lib/uploads";
import {
  MAX_PDF_BYTES,
  MAX_VIDEO_BYTES,
  PDF_MIMES,
  VIDEO_MIMES,
  mimeFromName,
  newId,
} from "@/lib/staff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isStaffRequest(request))) {
    return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const kind = form?.get("kind");
  if (!(file instanceof File) || (kind !== "video" && kind !== "pdf")) {
    return NextResponse.json({ error: "ファイルを選んでください。" }, { status: 400 });
  }
  const mime = mimeFromName(file.name, file.type || "");
  const allowed = kind === "video" ? VIDEO_MIMES : PDF_MIMES;
  const max = kind === "video" ? MAX_VIDEO_BYTES : MAX_PDF_BYTES;
  if (!allowed.has(mime)) {
    return NextResponse.json(
      { error: kind === "video" ? "MP4 / WebM / MOV の動画を選んでください。" : "PDFファイルを選んでください。" },
      { status: 400 },
    );
  }
  if (file.size <= 0 || file.size > max) {
    return NextResponse.json(
      { error: kind === "video" ? "動画は80MBまでです。" : "PDFは20MBまでです。" },
      { status: 400 },
    );
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const id = newId("media");
  const storagePath = await saveUpload(id, bytes);
  await sql(
    "insert into media_files (id, filename, mime, size, bytes, storage_path) values ($1, $2, $3, $4, $5, $6)",
    [id, file.name.slice(0, 180), mime, bytes.length, storagePath ? null : bytes, storagePath],
  );
  return NextResponse.json({ id, mime, size: bytes.length, filename: file.name });
}
