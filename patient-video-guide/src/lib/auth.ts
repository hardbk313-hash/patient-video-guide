import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { sql } from "./db";

const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
const SESSION_MS = 12 * 60 * 60 * 1000;

function safeEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

function safeEqualText(a: string, b: string): boolean {
  return safeEqual(Buffer.from(a), Buffer.from(b));
}

function scryptHash(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function localFallbackPassword(): Promise<string> {
  const path = ".local-staff-password";
  try {
    const existing = (await readFile(path, "utf8")).trim();
    if (existing) return existing;
  } catch {
    // create below
  }
  const generated = randomBytes(18).toString("base64url");
  await mkdir(".", { recursive: true });
  await writeFile(path, generated, { mode: 0o600 });
  return generated;
}

export async function staffPassword(): Promise<string | null> {
  const configured = process.env.STAFF_ADMIN_PASSWORD?.trim() ?? "";
  if (configured) return configured;
  if (published) return null;
  return localFallbackPassword();
}

async function storedPassword(): Promise<{ salt: string; hash: string } | null> {
  const rows = await sql<{ salt: string; hash: string }>(
    "select salt, hash from staff_password where id = 1",
  );
  return rows[0] ?? null;
}

export async function staffAuthReady(): Promise<boolean> {
  if (await storedPassword()) return true;
  return (await staffPassword()) !== null;
}

export async function passwordMatches(input: string): Promise<boolean> {
  const stored = await storedPassword();
  if (stored) {
    const actual = await scryptHash(input, stored.salt);
    return safeEqual(actual, Buffer.from(stored.hash, "hex"));
  }
  const expected = await staffPassword();
  if (!expected) return false;
  return safeEqualText(input, expected);
}

export async function saveStaffPassword(password: string): Promise<void> {
  const salt = randomBytes(16).toString("hex");
  const hash = (await scryptHash(password, salt)).toString("hex");
  await sql(
    `insert into staff_password (id, salt, hash, updated_at)
     values (1, $1, $2, now())
     on conflict (id) do update set salt = excluded.salt, hash = excluded.hash, updated_at = now()`,
    [salt, hash],
  );
}

export async function createStaffSession(): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_MS).toISOString();
  await sql("delete from staff_sessions where expires_at < now()");
  await sql("insert into staff_sessions (token_hash, expires_at) values ($1, $2)", [hashToken(token), expires]);
  return token;
}

export async function verifyStaffSession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const rows = await sql<{ token_hash: string }>(
    "select token_hash from staff_sessions where token_hash = $1 and expires_at > now()",
    [hashToken(token)],
  );
  return rows.length > 0;
}

export async function revokeStaffSession(token: string | undefined): Promise<void> {
  if (!token) return;
  await sql("delete from staff_sessions where token_hash = $1", [hashToken(token)]);
}

export function readBearerToken(request: Request): string | undefined {
  const header = request.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return undefined;
  const token = header.slice(7).trim();
  return token || undefined;
}

export async function isStaffRequest(request: Request): Promise<boolean> {
  return verifyStaffSession(readBearerToken(request));
}

export function clearStaffCookieHeader(secure: boolean): string {
  const parts = ["staff_session=", "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function requestIsSecure(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]?.trim() === "https";
  return new URL(request.url).protocol === "https:";
}

const attempts = new Map<string, { count: number; reset: number }>();

export function loginAllowed(ip: string): boolean {
  const now = Date.now();
  const row = attempts.get(ip);
  if (!row || row.reset < now) {
    attempts.set(ip, { count: 1, reset: now + 15 * 60 * 1000 });
    return true;
  }
  row.count += 1;
  return row.count <= 12;
}
