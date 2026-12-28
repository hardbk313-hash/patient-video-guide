import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { isAllowedMediaUrl } from "./embed";
import type { MediaKind } from "./types";

export { MAX_PDF_BYTES, MAX_VIDEO_BYTES, PDF_MIMES, VIDEO_MIMES, mimeFromName } from "./media-limits";

export function newId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

export function asText(value: unknown, max = 500): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function asInt(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function asBool(value: unknown): boolean {
  return value === true || value === "true" || value === 1;
}

export function asMediaKind(value: unknown): MediaKind {
  return value === "upload" || value === "url" ? value : "none";
}

export async function requireExisting(table: "categories" | "departments" | "contents" | "faqs", id: string) {
  const rows = await sql<{ id: string }>(`select id from ${table} where id = $1`, [id]);
  return rows.length > 0;
}

export function cleanUrl(value: unknown): string | null {
  const text = asText(value, 2000);
  if (!text) return null;
  return isAllowedMediaUrl(text) ? text : null;
}

