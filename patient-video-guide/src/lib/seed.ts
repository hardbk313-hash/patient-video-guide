import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "./db";
import { saveUpload } from "./uploads";

export const SAMPLE_MEDIA_ID = "media-sample-femur";
export const SAMPLE_PUBLIC_PATH = "/seed/sample.mp4";

async function readSampleVideo(): Promise<Buffer | null> {
  const candidates = [
    path.join(process.cwd(), "seed", "sample.mp4"),
    path.join(process.cwd(), "public", "seed", "sample.mp4"),
    path.join(process.cwd(), ".next", "server", "seed", "sample.mp4"),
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

export async function ensureSeedMedia(): Promise<void> {
  const existing = await sql<{ id: string }>("select id from media_files where id = $1", [SAMPLE_MEDIA_ID]);
  if (existing.length === 0) {
    const bytes = await readSampleVideo();
    if (bytes) {
      const storagePath = await saveUpload(SAMPLE_MEDIA_ID, bytes);
      await sql(
        `insert into media_files (id, filename, mime, size, bytes, storage_path)
         values ($1, $2, $3, $4, $5, $6)
         on conflict (id) do nothing`,
        [SAMPLE_MEDIA_ID, "sample-femur.mp4", "video/mp4", bytes.length, storagePath ? null : bytes, storagePath],
      );
    }
  }
  const stored = await sql<{ id: string }>("select id from media_files where id = $1", [SAMPLE_MEDIA_ID]);
  if (stored.length > 0) {
    await sql(
      `update contents
       set video_kind = 'upload', video_file_id = $1
       where id = 'item-femur' and (video_file_id is null or video_file_id = $1)`,
      [SAMPLE_MEDIA_ID],
    );
  }
}
