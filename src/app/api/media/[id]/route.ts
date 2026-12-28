import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "@/lib/db";
import { isStaffRequest } from "@/lib/auth";
import { mediaIsPublic } from "@/lib/catalog";
import { ensureSeedMedia, SAMPLE_MEDIA_ID } from "@/lib/seed";
import { readUpload } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type MediaRow = {
  mime: string;
  size: number;
  bytes: Buffer | Uint8Array | null;
  filename: string;
  storage_path: string | null;
};

function asBuffer(bytes: Buffer | Uint8Array): Buffer {
  return Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
}

function parseRange(header: string | null, size: number): { start: number; end: number } | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const start = match[1] === "" ? NaN : Number(match[1]);
  const end = match[2] === "" ? NaN : Number(match[2]);
  if (Number.isNaN(start) && Number.isNaN(end)) return null;
  if (Number.isNaN(start)) {
    const suffix = end;
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    return { start: Math.max(size - suffix, 0), end: size - 1 };
  }
  const from = start;
  const to = Number.isNaN(end) ? size - 1 : end;
  if (from < 0 || to < from || from >= size) return null;
  return { start: from, end: Math.min(to, size - 1) };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    return await serveMedia(request, context);
  } catch (error) {
    const message = error instanceof Error ? error.message : "media failed";
    console.error("media failed:", message);
    return new Response("動画を読み込めませんでした", { status: 500 });
  }
}

async function serveMedia(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSeedMedia();
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    return new Response("見つかりません", { status: 404 });
  }
  const staff = await isStaffRequest(request);
  if (!staff && !(await mediaIsPublic(id))) {
    return new Response("見つかりません", { status: 404 });
  }
  const rows = await sql<MediaRow>(
    "select mime, size, bytes, filename, storage_path from media_files where id = $1",
    [id],
  );
  let row = rows[0];
  const stored = row?.storage_path ? await readUpload(row.storage_path) : null;
  if (stored && row) {
    row = { ...row, bytes: stored, size: stored.length };
  }
  if (!row && id === SAMPLE_MEDIA_ID) {
    const candidates = [
      path.join(process.cwd(), "public", "seed", "sample.mp4"),
      path.join(process.cwd(), "seed", "sample.mp4"),
    ];
    for (const candidate of candidates) {
      try {
        const bytes = await readFile(candidate);
        row = { mime: "video/mp4", size: bytes.length, bytes, filename: "sample-femur.mp4", storage_path: null };
        break;
      } catch {
        // try the next deployed location
      }
    }
  }
  if (!row?.bytes) return new Response("見つかりません", { status: 404 });
  const bytes = asBuffer(row.bytes);
  const size = bytes.length;
  const range = parseRange(request.headers.get("range"), size);
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": row.mime || "application/octet-stream",
    "Cache-Control": "private, max-age=0, must-revalidate",
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(row.filename)}`,
  });
  if (!range) {
    headers.set("Content-Length", String(size));
    return new Response(new Uint8Array(bytes), { status: 200, headers });
  }
  const slice = bytes.subarray(range.start, range.end + 1);
  headers.set("Content-Length", String(slice.length));
  headers.set("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
  return new Response(new Uint8Array(slice), { status: 206, headers });
}
