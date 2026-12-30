import { normalizeFaqDepartments } from "./faq-departments";
import { openOfflineDb, saveMedia, getMedia } from "./offline";
import { withBase } from "./site";
import type { Catalog, Category, ContentItem, Department, FaqItem } from "./types";

const SAMPLE_MEDIA_ID = "media-sample-femur";

type StaticCatalog = Catalog;

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function seedCatalog(): StaticCatalog {
  const categories: Category[] = [
    { id: "cat-surgery", slug: "surgery", name: "手術の説明動画", kind: "video", sortOrder: 1, publishedCount: 1 },
    { id: "cat-exam", slug: "exam", name: "検査の説明動画", kind: "video", sortOrder: 2, publishedCount: 0 },
    { id: "cat-admission", slug: "admission", name: "入院案内の動画", kind: "video", sortOrder: 3, publishedCount: 0 },
    { id: "cat-pdf", slug: "pdf", name: "説明の資料（PDF）", kind: "pdf", sortOrder: 4, publishedCount: 0 },
    { id: "cat-faq", slug: "faq", name: "よくある質問", kind: "faq", sortOrder: 5, publishedCount: 0 },
  ];
  const departments: Department[] = [{ id: "dept-ortho", name: "整形外科", sortOrder: 1 }];
  const contents: ContentItem[] = [
    {
      id: "item-femur",
      categoryId: "cat-surgery",
      departmentId: "dept-ortho",
      title: "大腿骨近位部骨折の治療",
      description: "手術の流れと、手術の前後に気をつけることを説明します。",
      sortOrder: 1,
      published: true,
      videoKind: "upload",
      videoFileId: SAMPLE_MEDIA_ID,
      videoUrl: null,
      videoMime: "video/mp4",
      pdfKind: "none",
      pdfFileId: null,
      pdfUrl: null,
      viewCount: 0,
    },
  ];
  return { categories, departments, contents, faqs: [], generatedAt: new Date().toISOString() };
}

function recount(catalog: StaticCatalog): StaticCatalog {
  const faqs = catalog.faqs.filter((item) => item.published).length;
  return {
    ...catalog,
    categories: catalog.categories.map((category) => ({
      ...category,
      publishedCount:
        category.kind === "faq"
          ? faqs
          : catalog.contents.filter((item) => item.categoryId === category.id && item.published).length,
    })),
    generatedAt: new Date().toISOString(),
  };
}

async function readCatalog(): Promise<StaticCatalog | null> {
  const db = await openOfflineDb();
  const tx = db.transaction("staticCatalog", "readonly");
  const value = await new Promise<StaticCatalog | null>((resolve, reject) => {
    const request = tx.objectStore("staticCatalog").get("latest");
    request.onsuccess = () => resolve((request.result as StaticCatalog | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
  await txDone(tx);
  db.close();
  return value;
}

async function writeCatalog(catalog: StaticCatalog): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction("staticCatalog", "readwrite");
  tx.objectStore("staticCatalog").put(recount(catalog), "latest");
  await txDone(tx);
  db.close();
}

async function readMeta<T>(key: string): Promise<T | null> {
  const db = await openOfflineDb();
  const tx = db.transaction("staticMeta", "readonly");
  const value = await new Promise<T | null>((resolve, reject) => {
    const request = tx.objectStore("staticMeta").get(key);
    request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
  await txDone(tx);
  db.close();
  return value;
}

async function writeMeta(key: string, value: unknown): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction("staticMeta", "readwrite");
  tx.objectStore("staticMeta").put(value, key);
  await txDone(tx);
  db.close();
}

async function ensureSampleVideo(): Promise<void> {
  const existing = await getMedia(SAMPLE_MEDIA_ID);
  if (existing) return;
  try {
    const response = await fetch(withBase("/seed/sample.mp4"));
    if (!response.ok) return;
    const blob = await response.blob();
    await saveMedia({
      id: SAMPLE_MEDIA_ID,
      blob,
      mime: "video/mp4",
      filename: "sample-femur.mp4",
      savedAt: new Date().toISOString(),
      localOnly: false,
      contentId: "item-femur",
      role: "video",
    });
  } catch {
    // The sample file can still play from the static asset while the device is online.
  }
}

export async function ensureStaticSeed(): Promise<StaticCatalog> {
  const current = await readCatalog();
  const catalog = normalizeFaqDepartments(current ?? seedCatalog());
  const changed =
    !current ||
    catalog.departments.length !== current.departments.length ||
    catalog.faqs.some((faq) => current.faqs.find((row) => row.id === faq.id)?.departmentId !== faq.departmentId);
  if (changed) await writeCatalog(catalog);
  await ensureSampleVideo();
  return (await readCatalog()) ?? catalog;
}

export async function loadStaticCatalog(includeUnpublished: boolean): Promise<Catalog> {
  const catalog = await ensureStaticSeed();
  if (includeUnpublished) return catalog;
  return {
    ...catalog,
    contents: catalog.contents.filter((item) => item.published),
    faqs: catalog.faqs.filter((item) => item.published),
  };
}

export async function updateStaticCatalog(mutator: (catalog: StaticCatalog) => StaticCatalog): Promise<Catalog> {
  const catalog = await ensureStaticSeed();
  const next = recount(mutator(catalog));
  await writeCatalog(next);
  return next;
}

export async function recordStaticView(itemId: string, visitId: string): Promise<number | null> {
  const seen = (await readMeta<string[]>("views")) ?? [];
  const key = `${itemId}:${visitId}`;
  const catalog = await ensureStaticSeed();
  const item = catalog.contents.find((row) => row.id === itemId && row.published);
  if (!item) return null;
  if (seen.includes(key)) return item.viewCount;
  await writeMeta("views", [...seen, key].slice(-500));
  const next = await updateStaticCatalog((current) => ({
    ...current,
    contents: current.contents.map((row) => (row.id === itemId ? { ...row, viewCount: row.viewCount + 1 } : row)),
  }));
  return next.contents.find((row) => row.id === itemId)?.viewCount ?? item.viewCount + 1;
}

type PasswordRecord = { salt: string; hash: string };

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function staticPasswordConfigured(): Promise<boolean> {
  return (await readMeta<PasswordRecord>("password")) !== null;
}

export async function saveStaticPassword(password: string): Promise<void> {
  const salt = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const hash = await sha256(`${salt}:${password}`);
  await writeMeta("password", { salt, hash });
}

export async function staticPasswordMatches(password: string): Promise<boolean> {
  const stored = await readMeta<PasswordRecord>("password");
  if (!stored) return false;
  const hash = await sha256(`${stored.salt}:${password}`);
  return hash === stored.hash;
}

export function newStaticId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export type { Category, ContentItem, Department, FaqItem };
