import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "./db";
import { SAMPLE_FEMUR_PDF_FLAG, SAMPLE_PDF_MEDIA_ID, SAMPLE_PUBLIC_FILES } from "./sample-content";
import { saveUpload } from "./uploads";

export const SAMPLE_MEDIA_ID = "media-sample-femur";
export const SAMPLE_PUBLIC_PATH = "/seed/sample.mp4";

const SAMPLE_MEDIA = [
  { id: SAMPLE_MEDIA_ID, itemId: "item-femur", role: "video" as const },
  { id: "media-sample-mri", itemId: "item-sample-mri", role: "video" as const },
  { id: "media-sample-admission", itemId: "item-sample-admission", role: "video" as const },
  { id: SAMPLE_PDF_MEDIA_ID, itemId: "item-sample-pdf", role: "pdf" as const },
];

async function readSampleFile(publicPath: string): Promise<Buffer | null> {
  const relative = publicPath.replace(/^\//, "");
  const candidates = [
    path.join(process.cwd(), "seed", path.basename(relative)),
    path.join(process.cwd(), "public", relative),
    path.join(process.cwd(), ".next", "server", "seed", path.basename(relative)),
  ];
  for (const candidate of candidates) {
    try {
      return await readFile(candidate);
    } catch {
      // try the next deployed location
    }
  }
  return null;
}

async function ensureMediaFile(id: string): Promise<boolean> {
  const existing = await sql<{ id: string }>("select id from media_files where id = $1", [id]);
  if (existing.length > 0) return true;
  const file = SAMPLE_PUBLIC_FILES[id];
  if (!file) return false;
  const bytes = await readSampleFile(file.path);
  if (!bytes) return false;
  const storagePath = await saveUpload(id, bytes);
  await sql(
    `insert into media_files (id, filename, mime, size, bytes, storage_path)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (id) do nothing`,
    [id, file.filename, file.mime, bytes.length, storagePath ? null : bytes, storagePath],
  );
  const stored = await sql<{ id: string }>("select id from media_files where id = $1", [id]);
  return stored.length > 0;
}

export async function ensureSeedMedia(): Promise<void> {
  for (const sample of SAMPLE_MEDIA) {
    const ready = await ensureMediaFile(sample.id);
    if (!ready) continue;
    if (sample.role === "video") {
      const femur = sample.itemId === "item-femur";
      await sql(
        femur
          ? `update contents
             set video_kind = 'upload', video_file_id = $1
             where id = $2 and (video_file_id is null or video_file_id = $1)`
          : `update contents
             set video_file_id = $1
             where id = $2 and video_kind = 'upload' and (video_file_id is null or video_file_id = $1)`,
        [sample.id, sample.itemId],
      );
    } else {
      await sql(
        `update contents
         set pdf_file_id = $1
         where id = $2 and pdf_kind = 'upload' and (pdf_file_id is null or pdf_file_id = $1)`,
        [sample.id, sample.itemId],
      );
    }
  }

  const flagged = await sql<{ value: string }>("select value from app_kv where key = $1", [SAMPLE_FEMUR_PDF_FLAG]);
  if (flagged.length > 0) return;
  const pdfReady = await ensureMediaFile(SAMPLE_PDF_MEDIA_ID);
  if (!pdfReady) return;
  await sql(
    `update contents
     set pdf_kind = 'upload', pdf_file_id = $1
     where id = 'item-femur' and pdf_kind = 'none' and pdf_file_id is null`,
    [SAMPLE_PDF_MEDIA_ID],
  );
  await sql(
    `insert into app_kv (key, value) values ($1, '1')
     on conflict (key) do nothing`,
    [SAMPLE_FEMUR_PDF_FLAG],
  );
}

export async function readSeedFallback(id: string): Promise<{ bytes: Buffer; mime: string; filename: string } | null> {
  const file = SAMPLE_PUBLIC_FILES[id];
  if (!file) return null;
  const bytes = await readSampleFile(file.path);
  if (!bytes) return null;
  return { bytes, mime: file.mime, filename: file.filename };
}
