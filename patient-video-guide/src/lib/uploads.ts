import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const idPattern = /^[a-zA-Z0-9_-]{1,80}$/;

export function uploadDir(): string | null {
  const dir = process.env.UPLOAD_DIR?.trim() ?? "";
  return dir || null;
}

export function uploadFilePath(id: string): string | null {
  const dir = uploadDir();
  if (!dir || !idPattern.test(id)) return null;
  const root = path.resolve(dir);
  const file = path.resolve(root, id);
  if (file !== root && !file.startsWith(`${root}${path.sep}`)) return null;
  return file;
}

export async function saveUpload(id: string, bytes: Buffer): Promise<string | null> {
  const file = uploadFilePath(id);
  if (!file) return null;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
  return id;
}

export async function readUpload(storagePath: string | null | undefined): Promise<Buffer | null> {
  if (!storagePath || !idPattern.test(storagePath)) return null;
  const file = uploadFilePath(storagePath);
  if (!file) return null;
  try {
    return await readFile(file);
  } catch {
    return null;
  }
}
