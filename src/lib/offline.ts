import { normalizeFaqDepartments } from "./faq-departments";
import { isStaticEdition, withBase } from "./site";
import { loadStaticCatalog, recordStaticView } from "./static-store";
import type { Catalog } from "./types";

const DB_NAME = "patient-guide-offline";
const DB_VERSION = 3;

export type CachedMedia = {
  id: string;
  blob: Blob;
  mime: string;
  filename: string;
  savedAt: string;
  localOnly: boolean;
  contentId?: string;
  role?: "video" | "pdf";
};

export function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("catalog")) db.createObjectStore("catalog");
      if (!db.objectStoreNames.contains("media")) db.createObjectStore("media", { keyPath: "id" });
      if (!db.objectStoreNames.contains("pendingViews")) db.createObjectStore("pendingViews", { autoIncrement: true });
      if (!db.objectStoreNames.contains("staticCatalog")) db.createObjectStore("staticCatalog");
      if (!db.objectStoreNames.contains("staticMeta")) db.createObjectStore("staticMeta");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDb(): Promise<IDBDatabase> {
  return openOfflineDb();
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveCatalog(catalog: Catalog): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("catalog", "readwrite");
  tx.objectStore("catalog").put(catalog, "latest");
  await txDone(tx);
  db.close();
}

export async function loadCachedCatalog(): Promise<Catalog | null> {
  const db = await openDb();
  const tx = db.transaction("catalog", "readonly");
  const value = await new Promise<Catalog | null>((resolve, reject) => {
    const req = tx.objectStore("catalog").get("latest");
    req.onsuccess = () => {
      const stored = req.result as Catalog | undefined;
      resolve(stored ? normalizeFaqDepartments(stored) : null);
    };
    req.onerror = () => reject(req.error);
  });
  db.close();
  return value;
}

export async function saveMedia(record: CachedMedia): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("media", "readwrite");
  tx.objectStore("media").put(record);
  await txDone(tx);
  db.close();
}

export async function getMedia(id: string): Promise<CachedMedia | null> {
  const db = await openDb();
  const tx = db.transaction("media", "readonly");
  const value = await new Promise<CachedMedia | null>((resolve, reject) => {
    const req = tx.objectStore("media").get(id);
    req.onsuccess = () => resolve((req.result as CachedMedia | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return value;
}

export async function listMedia(): Promise<CachedMedia[]> {
  const db = await openDb();
  const tx = db.transaction("media", "readonly");
  const value = await new Promise<CachedMedia[]>((resolve, reject) => {
    const req = tx.objectStore("media").getAll();
    req.onsuccess = () => resolve((req.result as CachedMedia[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return value;
}

export async function deleteMedia(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("media", "readwrite");
  tx.objectStore("media").delete(id);
  await txDone(tx);
  db.close();
}

export async function storageEstimate(): Promise<{ usage: number; quota: number }> {
  if (!navigator.storage?.estimate) return { usage: 0, quota: 0 };
  const estimate = await navigator.storage.estimate();
  return { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isCatalog(value: unknown): value is Catalog {
  if (!value || typeof value !== "object") return false;
  const catalog = value as Catalog;
  return Array.isArray(catalog.categories) && Array.isArray(catalog.contents) && Array.isArray(catalog.departments);
}

export async function fetchCatalogOnline(): Promise<Catalog> {
  if (isStaticEdition()) {
    const catalog = await loadStaticCatalog(false);
    try {
      await saveCatalog(catalog);
    } catch {
      // The static catalog is already stored on this device.
    }
    return catalog;
  }
  const response = await fetch(withBase("/api/catalog"), { cache: "no-store", credentials: "same-origin" });
  if (!response.ok) throw new Error("catalog");
  const catalog = (await response.json()) as Catalog;
  if (!isCatalog(catalog)) throw new Error("catalog");
  try {
    await saveCatalog(catalog);
  } catch {
    // The home screen can still render when this device cannot write its offline cache.
  }
  return catalog;
}

export async function loadCatalogPreferNetwork(): Promise<{ catalog: Catalog; offline: boolean }> {
  try {
    const catalog = await fetchCatalogOnline();
    return { catalog, offline: false };
  } catch {
    try {
      const cached = await loadCachedCatalog();
      if (isCatalog(cached)) return { catalog: cached, offline: true };
    } catch {
      // IndexedDB may be unavailable; the network error is the one to report.
    }
    throw new Error("offline-empty");
  }
}

export async function downloadMediaToDevice(id: string, role: "video" | "pdf", contentId: string): Promise<void> {
  const response = isStaticEdition()
    ? await getMedia(id).then((media) => (media ? new Response(media.blob, { headers: { "Content-Type": media.mime } }) : new Response("missing", { status: 404 })))
    : await fetch(withBase(`/api/media/${id}`));
  if (!response.ok) throw new Error("download");
  const blob = await response.blob();
  const mime = response.headers.get("content-type") || blob.type || "application/octet-stream";
  await saveMedia({
    id,
    blob,
    mime,
    filename: id,
    savedAt: new Date().toISOString(),
    localOnly: false,
    contentId,
    role,
  });
  if ("caches" in window) {
    const cache = await caches.open("patient-guide-media-v1");
    await cache.put(`/api/media/${id}`, new Response(blob, { headers: { "Content-Type": mime, "Accept-Ranges": "bytes" } }));
  }
}

export async function saveLocalFile(
  contentId: string,
  role: "video" | "pdf",
  file: File,
): Promise<string> {
  const id = `local-${role}-${contentId}`;
  await saveMedia({
    id,
    blob: file,
    mime: file.type || (role === "pdf" ? "application/pdf" : "video/mp4"),
    filename: file.name,
    savedAt: new Date().toISOString(),
    localOnly: true,
    contentId,
    role,
  });
  return id;
}

export async function queueView(itemId: string, visitId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("pendingViews", "readwrite");
  tx.objectStore("pendingViews").add({ itemId, visitId, queuedAt: new Date().toISOString() });
  await txDone(tx);
}

export async function flushPendingViews(): Promise<void> {
  if (isStaticEdition()) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  const db = await openDb();
  const read = db.transaction("pendingViews", "readonly");
  const store = read.objectStore("pendingViews");
  const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
    const request = store.getAllKeys();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const values = await new Promise<Array<{ itemId: string; visitId?: string }>>((resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result as Array<{ itemId: string; visitId?: string }>);
    request.onerror = () => reject(request.error);
  });
  await txDone(read);
  for (let index = 0; index < keys.length; index += 1) {
    const itemId = values[index]?.itemId;
    const visitId = values[index]?.visitId;
    if (!itemId || !visitId) continue;
    try {
      const response = await fetch(`/api/items/${encodeURIComponent(itemId)}/view`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitId }),
      });
      if (!response.ok) continue;
      const write = db.transaction("pendingViews", "readwrite");
      write.objectStore("pendingViews").delete(keys[index]);
      await txDone(write);
    } catch {
      return;
    }
  }
}

export function newVisitId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID().replace(/-/g, "");
  return `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export async function recordView(itemId: string, visitId: string): Promise<void> {
  if (isStaticEdition()) {
    await recordStaticView(itemId, visitId);
    return;
  }
  try {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await queueView(itemId, visitId);
      return;
    }
    const response = await fetch(`/api/items/${encodeURIComponent(itemId)}/view`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitId }),
    });
    if (!response.ok) await queueView(itemId, visitId);
  } catch {
    await queueView(itemId, visitId);
  }
}

export async function warmAppShell(paths: string[]): Promise<void> {
  if (!("caches" in window)) return;
  const cache = await caches.open("patient-guide-shell-v1");
  await Promise.all(
    paths.map(async (path) => {
      try {
        const response = await fetch(withBase(path), { credentials: "same-origin" });
        if (response.ok) await cache.put(path, response.clone());
      } catch {
        // keep going
      }
    }),
  );
}
