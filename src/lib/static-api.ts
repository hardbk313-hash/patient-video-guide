import { getMedia, saveMedia } from "./offline";
import {
  loadStaticCatalog,
  newStaticId,
  recordStaticView,
  saveStaticPassword,
  staticPasswordConfigured,
  staticPasswordMatches,
  updateStaticCatalog,
} from "./static-store";
import { MAX_PDF_BYTES, MAX_VIDEO_BYTES, PDF_MIMES, VIDEO_MIMES, mimeFromName } from "./media-limits";
import { isAllowedMediaUrl } from "./embed";
import type { ContentItem, FaqItem } from "./types";

let staticSession = false;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function pathOf(input: RequestInfo | URL): string {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
  try {
    return new URL(raw, "https://patient-guide.local").pathname;
  } catch {
    return raw.split("?")[0] ?? raw;
  }
}

async function bodyJson(init: RequestInit): Promise<Record<string, unknown>> {
  if (!init.body || typeof init.body !== "string") return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function requireSession(): Response | null {
  return staticSession ? null : json({ error: "ログインが必要です。" }, 401);
}

export function clearStaticSession() {
  staticSession = false;
}

export async function staticApiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const path = pathOf(input);
  const method = (init.method ?? "GET").toUpperCase();

  if (path === "/api/catalog" && method === "GET") {
    return json(await loadStaticCatalog(false));
  }
  if (path === "/api/staff/session" && method === "GET") {
    const configured = await staticPasswordConfigured();
    return json({ ready: true, authenticated: staticSession, needsSetup: !configured });
  }
  if (path === "/api/staff/setup" && method === "POST") {
    if (await staticPasswordConfigured()) return json({ error: "職員用パスワードはすでに設定されています。" }, 409);
    const body = await bodyJson(init);
    const password = text(body.password, 200);
    const confirmPassword = text(body.confirmPassword, 200);
    if (password.length < 8) return json({ error: "パスワードは8文字以上にしてください。" }, 400);
    if (password !== confirmPassword) return json({ error: "パスワードと確認用の入力が一致しません。" }, 400);
    await saveStaticPassword(password);
    return json({ ok: true });
  }
  if (path === "/api/staff/login" && method === "POST") {
    const body = await bodyJson(init);
    const password = text(body.password, 200);
    if (!(await staticPasswordMatches(password))) return json({ error: "パスワードが違います。" }, 401);
    staticSession = true;
    return json({ ok: true, token: "static-session" });
  }
  if (path === "/api/staff/logout" && method === "POST") {
    staticSession = false;
    return json({ ok: true });
  }
  if (path === "/api/staff/password" && method === "POST") {
    const denied = requireSession();
    if (denied) return denied;
    const body = await bodyJson(init);
    const currentPassword = text(body.currentPassword, 200);
    const newPassword = text(body.newPassword, 200);
    const confirmPassword = text(body.confirmPassword, 200);
    if (!(await staticPasswordMatches(currentPassword))) return json({ error: "現在のパスワードが違います。" }, 401);
    if (newPassword.length < 8) return json({ error: "新しいパスワードは8文字以上にしてください。" }, 400);
    if (newPassword !== confirmPassword) return json({ error: "新しいパスワードと確認用の入力が一致しません。" }, 400);
    if (newPassword === currentPassword) return json({ error: "新しいパスワードは、現在のパスワードと違うものにしてください。" }, 400);
    await saveStaticPassword(newPassword);
    return json({ ok: true });
  }
  if (path === "/api/staff/catalog" && method === "GET") {
    const denied = requireSession();
    if (denied) return denied;
    return json(await loadStaticCatalog(true));
  }
  if (path === "/api/staff/upload" && method === "POST") {
    const denied = requireSession();
    if (denied) return denied;
    const form = init.body instanceof FormData ? init.body : null;
    const file = form?.get("file");
    const kind = form?.get("kind");
    if (!(file instanceof File) || (kind !== "video" && kind !== "pdf")) return json({ error: "ファイルを選んでください。" }, 400);
    const mime = mimeFromName(file.name, file.type || "");
    const allowed = kind === "video" ? VIDEO_MIMES : PDF_MIMES;
    const max = kind === "video" ? MAX_VIDEO_BYTES : MAX_PDF_BYTES;
    if (!allowed.has(mime)) {
      return json({ error: kind === "video" ? "MP4 / WebM / MOV の動画を選んでください。" : "PDFファイルを選んでください。" }, 400);
    }
    if (file.size <= 0 || file.size > max) {
      return json({ error: kind === "video" ? "動画は80MBまでです。" : "PDFは20MBまでです。" }, 400);
    }
    const id = newStaticId("media");
    await saveMedia({
      id,
      blob: file,
      mime,
      filename: file.name,
      savedAt: new Date().toISOString(),
      localOnly: false,
    });
    return json({ id, mime, size: file.size, filename: file.name });
  }
  if (path.startsWith("/api/media/") && method === "GET") {
    const id = decodeURIComponent(path.slice("/api/media/".length));
    const media = await getMedia(id);
    if (!media) return new Response("見つかりません", { status: 404 });
    return new Response(media.blob, { status: 200, headers: { "Content-Type": media.mime } });
  }
  if (path.startsWith("/api/items/") && path.endsWith("/view") && method === "POST") {
    const id = decodeURIComponent(path.slice("/api/items/".length, -"/view".length));
    const body = await bodyJson(init);
    const visitId = text(body.visitId, 80) || newStaticId("visit");
    const viewCount = await recordStaticView(id, visitId);
    if (viewCount === null) return json({ error: "見つかりません" }, 404);
    return json({ viewCount });
  }

  const denied = requireSession();
  if (denied) return denied;

  if (path === "/api/staff/contents" && method === "POST") {
    const body = await bodyJson(init);
    const saved = await saveContent(null, body);
    return saved;
  }
  const contentMatch = path.match(/^\/api\/staff\/contents\/([^/]+)$/);
  if (contentMatch && method === "PATCH") return saveContent(decodeURIComponent(contentMatch[1]), await bodyJson(init));
  if (contentMatch && method === "DELETE") {
    const id = decodeURIComponent(contentMatch[1]);
    await updateStaticCatalog((catalog) => ({ ...catalog, contents: catalog.contents.filter((item) => item.id !== id) }));
    return json({ ok: true });
  }
  if (path === "/api/staff/departments" && method === "POST") {
    const name = text((await bodyJson(init)).name, 40);
    if (!name) return json({ error: "診療科名を入力してください。" }, 400);
    const id = newStaticId("dept");
    await updateStaticCatalog((catalog) => ({
      ...catalog,
      departments: [...catalog.departments, { id, name, sortOrder: catalog.departments.length + 1 }],
    }));
    return json({ id });
  }
  const departmentMatch = path.match(/^\/api\/staff\/departments\/([^/]+)$/);
  if (departmentMatch && method === "PATCH") {
    const id = decodeURIComponent(departmentMatch[1]);
    const body = await bodyJson(init);
    const name = text(body.name, 40);
    if (!name) return json({ error: "診療科名を入力してください。" }, 400);
    await updateStaticCatalog((catalog) => ({
      ...catalog,
      departments: catalog.departments.map((item) =>
        item.id === id ? { ...item, name, sortOrder: Number(body.sortOrder) || item.sortOrder } : item,
      ),
    }));
    return json({ ok: true });
  }
  if (departmentMatch && method === "DELETE") {
    const id = decodeURIComponent(departmentMatch[1]);
    const catalog = await loadStaticCatalog(true);
    if (catalog.contents.some((item) => item.departmentId === id) || catalog.faqs.some((item) => item.departmentId === id)) {
      return json({ error: "この診療科には資料または質問が残っています。" }, 409);
    }
    await updateStaticCatalog((current) => ({
      ...current,
      departments: current.departments.filter((item) => item.id !== id),
    }));
    return json({ ok: true });
  }
  const categoryMatch = path.match(/^\/api\/staff\/categories\/([^/]+)$/);
  if (categoryMatch && method === "PATCH") {
    const id = decodeURIComponent(categoryMatch[1]);
    const body = await bodyJson(init);
    const name = text(body.name, 40);
    if (!name) return json({ error: "カテゴリ名を入力してください。" }, 400);
    await updateStaticCatalog((catalog) => ({
      ...catalog,
      categories: catalog.categories.map((item) =>
        item.id === id ? { ...item, name, sortOrder: Number(body.sortOrder) || item.sortOrder } : item,
      ),
    }));
    return json({ ok: true });
  }
  if (path === "/api/staff/faqs" && method === "POST") return saveFaq(null, await bodyJson(init));
  const faqMatch = path.match(/^\/api\/staff\/faqs\/([^/]+)$/);
  if (faqMatch && method === "PATCH") return saveFaq(decodeURIComponent(faqMatch[1]), await bodyJson(init));
  if (faqMatch && method === "DELETE") {
    const id = decodeURIComponent(faqMatch[1]);
    await updateStaticCatalog((catalog) => ({ ...catalog, faqs: catalog.faqs.filter((item) => item.id !== id) }));
    return json({ ok: true });
  }
  if (path === "/api/staff/reorder" && method === "POST") {
    const body = await bodyJson(init);
    const kind = text(body.kind, 40);
    const ids = Array.isArray(body.ids) ? body.ids.map((id) => text(id, 80)).filter(Boolean) : [];
    await updateStaticCatalog((catalog) => {
      const order = new Map(ids.map((id, index) => [id, index + 1]));
      if (kind === "departments") {
        return { ...catalog, departments: catalog.departments.map((item) => ({ ...item, sortOrder: order.get(item.id) ?? item.sortOrder })) };
      }
      if (kind === "categories") {
        return { ...catalog, categories: catalog.categories.map((item) => ({ ...item, sortOrder: order.get(item.id) ?? item.sortOrder })) };
      }
      if (kind === "faqs") {
        return { ...catalog, faqs: catalog.faqs.map((item) => ({ ...item, sortOrder: order.get(item.id) ?? item.sortOrder })) };
      }
      return catalog;
    });
    return json({ ok: true });
  }
  return json({ error: "見つかりません" }, 404);
}

async function saveContent(id: string | null, body: Record<string, unknown>): Promise<Response> {
  const title = text(body.title, 120);
  const categoryId = text(body.categoryId, 80);
  const departmentId = text(body.departmentId, 80);
  const catalog = await loadStaticCatalog(true);
  if (!title || !catalog.categories.some((item) => item.id === categoryId) || !catalog.departments.some((item) => item.id === departmentId)) {
    return json({ error: "タイトル、カテゴリ、診療科を確認してください。" }, 400);
  }
  const videoKind = body.videoKind === "upload" || body.videoKind === "url" ? body.videoKind : "none";
  const pdfKind = body.pdfKind === "upload" || body.pdfKind === "url" ? body.pdfKind : "none";
  const videoFileId = text(body.videoFileId, 80) || null;
  const pdfFileId = text(body.pdfFileId, 80) || null;
  const videoUrl = videoKind === "url" ? text(body.videoUrl, 2000) : "";
  const pdfUrl = pdfKind === "url" ? text(body.pdfUrl, 2000) : "";
  if (videoKind === "url" && !isAllowedMediaUrl(videoUrl)) return json({ error: "動画のURLは http または https で入力してください。" }, 400);
  if (pdfKind === "url" && !isAllowedMediaUrl(pdfUrl)) return json({ error: "PDFのURLは http または https で入力してください。" }, 400);
  if (videoKind === "upload" && !(videoFileId && (await getMedia(videoFileId)))) {
    return json({ error: "動画ファイルをアップロードしてください。" }, 400);
  }
  if (pdfKind === "upload" && !(pdfFileId && (await getMedia(pdfFileId)))) {
    return json({ error: "PDFファイルをアップロードしてください。" }, 400);
  }
  const next: ContentItem = {
    id: id ?? newStaticId("item"),
    categoryId,
    departmentId,
    title,
    description: text(body.description, 500),
    sortOrder: Number(body.sortOrder) || 0,
    published: body.published === true,
    videoKind,
    videoFileId: videoKind === "upload" ? videoFileId : null,
    videoUrl: videoKind === "url" ? videoUrl : null,
    videoMime: null,
    pdfKind,
    pdfFileId: pdfKind === "upload" ? pdfFileId : null,
    pdfUrl: pdfKind === "url" ? pdfUrl : null,
    viewCount: catalog.contents.find((item) => item.id === id)?.viewCount ?? 0,
  };
  await updateStaticCatalog((current) => ({
    ...current,
    contents: id ? current.contents.map((item) => (item.id === id ? next : item)) : [...current.contents, next],
  }));
  return json({ id: next.id, ok: true });
}

async function saveFaq(id: string | null, body: Record<string, unknown>): Promise<Response> {
  const question = text(body.question, 200);
  const answer = text(body.answer, 2000);
  if (!question || !answer) return json({ error: "質問と答えを入力してください。" }, 400);
  const catalog = await loadStaticCatalog(true);
  const departmentId = text(body.departmentId, 80);
  if (!departmentId || !catalog.departments.some((item) => item.id === departmentId)) {
    return json({ error: "診療科を選んでください。" }, 400);
  }
  const next: FaqItem = {
    id: id ?? newStaticId("faq"),
    departmentId,
    question,
    answer,
    sortOrder: Number(body.sortOrder) || 0,
    published: body.published === true,
  };
  await updateStaticCatalog((current) => ({
    ...current,
    faqs: id ? current.faqs.map((item) => (item.id === id ? next : item)) : [...current.faqs, next],
  }));
  return json({ id: next.id, ok: true });
}
