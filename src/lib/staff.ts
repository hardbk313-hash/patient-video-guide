import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { isAllowedMediaUrl } from "./embed";
import type { MediaKind } from "./types";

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

export const VIDEO_MIMES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
export const PDF_MIMES = new Set(["application/pdf"]);
export const MAX_VIDEO_BYTES = 80 * 1024 * 1024;
export const MAX_PDF_BYTES = 20 * 1024 * 1024;

export function mimeFromName(name: string, fallback: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return fallback;
}
