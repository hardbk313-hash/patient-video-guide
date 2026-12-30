"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { detectVideoEmbed } from "@/lib/embed";
import {
  deleteMedia,
  downloadMediaToDevice,
  fetchCatalogOnline,
  formatBytes,
  listMedia,
  loadCachedCatalog,
  saveLocalFile,
  storageEstimate,
  warmAppShell,
} from "@/lib/offline";
import { clearStaffToken, endStaffVisit, setStaffToken, staffFetch } from "@/lib/staff-client";
import { appHref, isStaticEdition } from "@/lib/site";
import type { Catalog, ContentItem, FaqItem } from "@/lib/types";

type Session = { ready: boolean; authenticated: boolean; needsSetup?: boolean };

const emptyForm = {
  id: "",
  title: "",
  description: "",
  categoryId: "",
  departmentId: "",
  sortOrder: 1,
  published: true,
  videoKind: "none" as ContentItem["videoKind"],
  videoFileId: "",
  videoUrl: "",
  pdfKind: "none" as ContentItem["pdfKind"],
  pdfFileId: "",
  pdfUrl: "",
};

export function StaffApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [online, setOnline] = useState(true);

  async function refreshReady() {
    try {
      const response = await staffFetch("/api/staff/session", { cache: "no-store" });
      const data = (await response.json()) as Session;
      setSession({ ready: data.ready, authenticated: false, needsSetup: data.needsSetup });
      setOnline(true);
    } catch {
      setOnline(false);
      setSession({ ready: true, authenticated: false });
    }
  }

  async function refreshCatalog() {
    try {
      const response = await staffFetch("/api/staff/catalog");
      if (!response.ok) throw new Error("catalog");
      const data = (await response.json()) as Catalog;
      setCatalog(data);
      setOnline(true);
    } catch {
      const cached = await loadCachedCatalog();
      if (cached) setCatalog(cached);
      setOnline(false);
    }
  }

  useEffect(() => {
    clearStaffToken();
    setCatalog(null);
    refreshReady();
    const sync = () => setOnline(navigator.onLine);
    const leave = () => {
      void endStaffVisit();
    };
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      clearStaffToken();
      setCatalog(null);
      setSession((current) => ({ ready: current?.ready ?? true, authenticated: false, needsSetup: current?.needsSetup }));
    };
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", restore);
      void endStaffVisit();
    };
  }, []);

  async function login(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await staffFetch("/api/staff/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string; token?: string };
    if (!response.ok || !data.token) {
      setError(data.error || "ログインできませんでした。");
      return;
    }
    setStaffToken(data.token);
    setPassword("");
    setSession({ ready: true, authenticated: true });
    await refreshCatalog();
  }

  async function logout() {
    await endStaffVisit();
    setCatalog(null);
    setPassword("");
    setSession({ ready: true, authenticated: false });
  }

  async function returnToPatients() {
    await endStaffVisit();
    window.location.href = appHref("/");
  }

  if (!session) {
    return (
      <main className="app-shell">
        <div className="wrap">
          <p className="notice">読み込んでいます…</p>
        </div>
      </main>
    );
  }

  if (!session.ready) {
    return (
      <main className="app-shell">
        <div className="wrap">
          <a className="back-btn" href={appHref("/")}>＜ 患者画面にもどる</a>
          <h1 className="page-title">資料の登録（職員用）</h1>
          <p className="notice">職員用パスワードがまだ設定されていません。設定が終わるまで、この画面は使えません。</p>
        </div>
      </main>
    );
  }

  if (session.needsSetup) {
    return <StaffPasswordSetup onDone={() => setSession({ ready: true, authenticated: false, needsSetup: false })} />;
  }

  if (!session.authenticated) {
    return (
      <main className="app-shell">
        <div className="wrap">
          <a className="back-btn" href={appHref("/")}>＜ 患者画面にもどる</a>
          <h1 className="page-title">資料の登録（職員用）</h1>
          <p className="page-sub">職員用パスワードを入力してください</p>
          {!online && !isStaticEdition() ? <p className="offline-banner">オフラインです。ログインにはインターネット接続が必要です。</p> : null}
          <form className="staff-card" onSubmit={login} autoComplete="off">
            <label className="field">
              パスワード
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />
            </label>
            {error ? <p className="notice">{error}</p> : null}
            <button className="solid-btn" type="submit">ログイン</button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <div className="wrap">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <button className="back-btn" type="button" onClick={returnToPatients}>＜ 患者画面にもどる</button>
          <button className="ghost-btn" onClick={logout}>ログアウト</button>
        </div>
        <h1 className="page-title">資料の登録（職員用）</h1>
        <p className={online || isStaticEdition() ? "status-ok" : "offline-banner"}>
          {isStaticEdition() ? "この端末に保存しています" : online ? "オンラインです" : "オフラインです。登録や変更は接続後に行ってください。"}
        </p>
        {catalog ? <StaffBody catalog={catalog} online={online} onReload={refreshCatalog} /> : <p className="notice">一覧を読み込んでいます…</p>}
      </div>
    </main>
  );
}

function StaffPasswordSetup({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");

  async function setup(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await staffFetch("/api/staff/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, confirmPassword }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setError(data.error || "パスワードを設定できませんでした。");
      return;
    }
    onDone();
  }

  return (
    <main className="app-shell">
      <div className="wrap">
        <a className="back-btn" href={appHref("/")}>＜ 患者画面にもどる</a>
        <h1 className="page-title">資料の登録（職員用）</h1>
        <p className="page-sub">初回職員パスワードの設定</p>
        <form className="staff-card" onSubmit={setup} autoComplete="off">
          <label className="field">
            パスワード
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
          </label>
          <label className="field">
            パスワード（確認）
            <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
          </label>
          {error ? <p className="notice">{error}</p> : null}
          <button className="solid-btn" type="submit">パスワードを設定する</button>
        </form>
      </div>
    </main>
  );
}

function PasswordManager({ online }: { online: boolean }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    if (!online && !isStaticEdition()) {
      setMessage("パスワードの変更にはインターネット接続が必要です。");
      return;
    }
    const response = await staffFetch("/api/staff/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setMessage(data.error || "パスワードを変更できませんでした。");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setMessage("パスワードを変更しました。次回から新しいパスワードを入力してください。");
  }

  return (
    <section className="staff-card">
      <h2>職員用パスワードの変更</h2>
      <p className="page-sub">変更後は、次にこの画面を開いたときから新しいパスワードが必要です。</p>
      <form onSubmit={changePassword} autoComplete="off">
        <label className="field">
          現在のパスワード
          <input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="new-password" required />
        </label>
        <label className="field">
          新しいパスワード
          <input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" required minLength={8} />
        </label>
        <label className="field">
          新しいパスワード（確認）
          <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" required minLength={8} />
        </label>
        {message ? <p className="notice">{message}</p> : null}
        <button className="solid-btn" type="submit">パスワードを変更する</button>
      </form>
    </section>
  );
}

function StaffMediaPreview({ fileId }: { fileId: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    staffFetch(`/api/media/${fileId}`)
      .then(async (response) => {
        if (!response.ok) return;
        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setSrc(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId]);
  if (!src) return <p className="page-sub">プレビューを読み込んでいます…</p>;
  return <video className="pdf-frame" style={{ minHeight: 220, background: "#111" }} src={src} controls />;
}

function StaffBody({ catalog, online, onReload }: { catalog: Catalog; online: boolean; onReload: () => Promise<void> }) {
  return (
    <>
      <OfflinePanel catalog={catalog} />
      <PasswordManager online={online} />
      <ContentManager catalog={catalog} online={online} onReload={onReload} />
      <DepartmentManager catalog={catalog} online={online} onReload={onReload} />
      <CategoryManager catalog={catalog} online={online} onReload={onReload} />
      <FaqManager catalog={catalog} online={online} onReload={onReload} />
    </>
  );
}

function OfflinePanel({ catalog }: { catalog: Catalog }) {
  const [cachedIds, setCachedIds] = useState<Set<string>>(new Set());
  const [usage, setUsage] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function refreshStatus() {
    const media = await listMedia();
    setCachedIds(new Set(media.map((item) => item.id)));
    const estimate = await storageEstimate();
    const localBytes = media.reduce((sum, item) => sum + item.blob.size, 0);
    setUsage(`この端末の保存量: ${formatBytes(localBytes)}（ブラウザ全体 ${formatBytes(estimate.usage)} / ${formatBytes(estimate.quota || 0)}）`);
  }

  useEffect(() => {
    refreshStatus();
  }, [catalog]);

  const uploadItems = catalog.contents.filter((item) => item.videoKind === "upload" || item.pdfKind === "upload");

  async function bulkDownload() {
    setBusy(true);
    setMessage("保存しています…");
    try {
      await fetchCatalogOnline();
      const paths = ["/", "/staff", ...catalog.categories.map((category) => `/c/${category.slug}`)];
      for (const item of catalog.contents.filter((row) => row.published)) {
        const category = catalog.categories.find((row) => row.id === item.categoryId);
        if (category) paths.push(`/c/${category.slug}/${item.departmentId}`);
        paths.push(category?.kind === "pdf" && item.videoKind === "none" ? `/pdf/${item.id}` : `/watch/${item.id}`);
      }
      for (const faq of catalog.faqs.filter((row) => row.published)) {
        const category = catalog.categories.find((row) => row.kind === "faq");
        if (category) paths.push(`/c/${category.slug}/${faq.departmentId}`);
      }
      await warmAppShell(paths);
      for (const item of catalog.contents) {
        if (item.videoKind === "upload" && item.videoFileId) {
          await downloadMediaToDevice(item.videoFileId, "video", item.id);
        }
        if (item.pdfKind === "upload" && item.pdfFileId) {
          await downloadMediaToDevice(item.pdfFileId, "pdf", item.id);
        }
      }
      await refreshStatus();
      setMessage("この端末へのオフライン保存が終わりました。電波のない場所でも、保存した動画とPDFをご覧いただけます。");
    } catch {
      setMessage("保存できませんでした。オンラインでもう一度お試しください。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="staff-card">
      <h2>オフライン保存</h2>
      <p>病院のiPadなど、電波のない場所で使う端末では、接続中にまとめて保存してください。</p>
      <p>{usage}</p>
      <button className="solid-btn" disabled={busy} onClick={bulkDownload}>
        この端末にオフライン保存（一括ダウンロード）
      </button>
      {message ? <p className="notice">{message}</p> : null}
      <div style={{ marginTop: 16 }}>
        {uploadItems.map((item) => {
          const videoReady = item.videoFileId ? cachedIds.has(item.videoFileId) || cachedIds.has(`local-video-${item.id}`) : true;
          const pdfReady = item.pdfFileId ? cachedIds.has(item.pdfFileId) || cachedIds.has(`local-pdf-${item.id}`) : true;
          const ready = (item.videoKind !== "upload" || videoReady) && (item.pdfKind !== "upload" || pdfReady);
          return (
            <div className="item-row" key={item.id}>
              <div>
                <strong>{item.title}</strong>
                <div className={ready ? "status-ok" : "status-miss"}>{ready ? "この端末に保存済み" : "未保存"}</div>
              </div>
              <LocalAttach item={item} onSaved={refreshStatus} />
            </div>
          );
        })}
      </div>
    </section>
  );
}

function LocalAttach({ item, onSaved }: { item: ContentItem; onSaved: () => Promise<void> }) {
  async function onFile(role: "video" | "pdf", file: File | undefined) {
    if (!file) return;
    await saveLocalFile(item.id, role, file);
    await onSaved();
  }
  return (
    <div className="row">
      <label className="ghost-btn">
        この端末に動画を保存
        <input hidden type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" onChange={(event) => onFile("video", event.target.files?.[0])} />
      </label>
      <label className="ghost-btn">
        この端末にPDFを保存
        <input hidden type="file" accept="application/pdf,.pdf" onChange={(event) => onFile("pdf", event.target.files?.[0])} />
      </label>
      <button
        className="danger-btn"
        type="button"
        onClick={async () => {
          if (item.videoFileId) await deleteMedia(item.videoFileId);
          if (item.pdfFileId) await deleteMedia(item.pdfFileId);
          await deleteMedia(`local-video-${item.id}`);
          await deleteMedia(`local-pdf-${item.id}`);
          await onSaved();
        }}
      >
        端末の保存を消す
      </button>
    </div>
  );
}

function ContentManager({ catalog, online, onReload }: { catalog: Catalog; online: boolean; onReload: () => Promise<void> }) {
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState("");
  const preview = form.videoKind === "url" && form.videoUrl ? detectVideoEmbed(form.videoUrl) : null;

  function edit(item: ContentItem) {
    setForm({
      id: item.id,
      title: item.title,
      description: item.description,
      categoryId: item.categoryId,
      departmentId: item.departmentId,
      sortOrder: item.sortOrder,
      published: item.published,
      videoKind: item.videoKind,
      videoFileId: item.videoFileId ?? "",
      videoUrl: item.videoUrl ?? "",
      pdfKind: item.pdfKind,
      pdfFileId: item.pdfFileId ?? "",
      pdfUrl: item.pdfUrl ?? "",
    });
    setMessage("");
  }

  async function upload(kind: "video" | "pdf", file: File | undefined) {
    if (!file) return;
    const body = new FormData();
    body.set("file", file);
    body.set("kind", kind);
    const response = await staffFetch("/api/staff/upload", { method: "POST", body });
    const data = (await response.json()) as { id?: string; error?: string };
    if (!response.ok || !data.id) {
      setMessage(data.error || "アップロードできませんでした。");
      return;
    }
    setForm((current) => (kind === "video" ? { ...current, videoFileId: data.id!, videoKind: "upload" } : { ...current, pdfFileId: data.id!, pdfKind: "upload" }));
    setMessage(kind === "video" ? "動画をアップロードしました。" : "PDFをアップロードしました。");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const payload = {
      ...form,
      videoFileId: form.videoFileId || null,
      pdfFileId: form.pdfFileId || null,
    };
    const response = await staffFetch(form.id ? `/api/staff/contents/${form.id}` : "/api/staff/contents", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setMessage(data.error || "保存できませんでした。");
      return;
    }
    setForm(emptyForm);
    setMessage("保存しました。");
    await onReload();
  }

  async function remove(id: string) {
    if (!confirm("この資料を削除しますか？")) return;
    await staffFetch(`/api/staff/contents/${id}`, { method: "DELETE" });
    await onReload();
  }

  const sorted = useMemo(() => [...catalog.contents].sort((a, b) => a.sortOrder - b.sortOrder), [catalog.contents]);

  return (
    <section className="staff-card">
      <h2>動画・資料の登録・編集・削除</h2>
      <form onSubmit={save}>
        <label className="field">タイトル<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
        <label className="field">説明<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <label className="field">カテゴリ
          <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} required>
            <option value="">選んでください</option>
            {catalog.categories.filter((category) => category.kind !== "faq").map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </label>
        <label className="field">診療科
          <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} required>
            <option value="">選んでください</option>
            {catalog.departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </select>
        </label>
        <label className="field">表示順<input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} /></label>
        <label className="row"><input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> 公開する</label>

        <h3>動画</h3>
        <div className="row">
          <label><input type="radio" checked={form.videoKind === "none"} onChange={() => setForm({ ...form, videoKind: "none" })} /> なし</label>
          <label><input type="radio" checked={form.videoKind === "upload"} onChange={() => setForm({ ...form, videoKind: "upload" })} /> ファイルアップロード</label>
          <label><input type="radio" checked={form.videoKind === "url"} onChange={() => setForm({ ...form, videoKind: "url" })} /> URL登録</label>
        </div>
        {form.videoKind === "upload" ? (
          <label className="field">MP4 / WebM / MOV
            <input type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" onChange={(e) => upload("video", e.target.files?.[0])} />
            {form.videoFileId ? <span>登録済みファイル: {form.videoFileId}</span> : null}
          </label>
        ) : null}
        {form.videoKind === "url" ? (
          <label className="field">YouTube / Googleドライブ / Vimeo / 動画ファイルのURL
            <input value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} placeholder="https://" />
          </label>
        ) : null}
        {preview && preview.kind !== "unknown" ? <p className="status-ok">動画URLを確認しました（{preview.kind}）。</p> : null}
        {preview?.kind === "unknown" ? <p className="status-miss">このURLは埋め込みできない可能性があります。直接の動画ファイルURLか、対応サービスをご確認ください。</p> : null}
        {form.videoKind === "upload" && form.videoFileId ? (
          <StaffMediaPreview fileId={form.videoFileId} />
        ) : null}

        <h3>PDF（任意）</h3>
        <div className="row">
          <label><input type="radio" checked={form.pdfKind === "none"} onChange={() => setForm({ ...form, pdfKind: "none" })} /> なし</label>
          <label><input type="radio" checked={form.pdfKind === "upload"} onChange={() => setForm({ ...form, pdfKind: "upload" })} /> PDFファイルアップロード</label>
          <label><input type="radio" checked={form.pdfKind === "url"} onChange={() => setForm({ ...form, pdfKind: "url" })} /> PDFのURL登録</label>
        </div>
        {form.pdfKind === "upload" ? (
          <label className="field">PDFファイル
            <input type="file" accept="application/pdf,.pdf" onChange={(e) => upload("pdf", e.target.files?.[0])} />
            {form.pdfFileId ? <span>登録済みファイル: {form.pdfFileId}</span> : null}
          </label>
        ) : null}
        {form.pdfKind === "url" ? (
          <label className="field">PDFのURL<input value={form.pdfUrl} onChange={(e) => setForm({ ...form, pdfUrl: e.target.value })} placeholder="https://" /></label>
        ) : null}

        {message ? <p className="notice">{message}</p> : null}
        <div className="row">
          <button className="solid-btn" type="submit" disabled={!online && !isStaticEdition()}>{form.id ? "更新する" : "登録する"}</button>
          <button className="ghost-btn" type="button" onClick={() => setForm(emptyForm)}>入力を消す</button>
        </div>
      </form>

      <div style={{ marginTop: 18 }}>
        {sorted.map((item) => (
          <div className="item-row" key={item.id}>
            <div>
              <strong>{item.title}</strong>
              <div>{item.published ? "公開中" : "非公開"} / 表示順 {item.sortOrder}</div>
              <div>視聴回数: {item.viewCount ?? 0}回</div>
            </div>
            <div className="row">
              <button className="ghost-btn" type="button" onClick={() => edit(item)}>編集</button>
              <button className="danger-btn" type="button" disabled={!online && !isStaticEdition()} onClick={() => remove(item.id)}>削除</button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function DepartmentManager({ catalog, online, onReload }: { catalog: Catalog; online: boolean; onReload: () => Promise<void> }) {
  const [name, setName] = useState("");
  async function add(event: FormEvent) {
    event.preventDefault();
    await staffFetch("/api/staff/departments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    setName("");
    await onReload();
  }
  async function rename(id: string, next: string, sortOrder: number) {
    await staffFetch(`/api/staff/departments/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: next, sortOrder }) });
    await onReload();
  }
  async function move(index: number, delta: number) {
    const ids = catalog.departments.map((item) => item.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    await staffFetch("/api/staff/reorder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "departments", ids }) });
    await onReload();
  }
  return (
    <section className="staff-card">
      <h2>診療科の管理</h2>
      <form className="row" onSubmit={add}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="例：外科" />
        <button className="solid-btn" disabled={!online && !isStaticEdition()}>追加</button>
      </form>
      {catalog.departments.map((department, index) => (
        <div className="item-row" key={department.id}>
          <input defaultValue={department.name} onBlur={(e) => rename(department.id, e.target.value, department.sortOrder)} />
          <div className="row">
            <button className="ghost-btn" type="button" disabled={!online && !isStaticEdition()} onClick={() => move(index, -1)}>上へ</button>
            <button className="ghost-btn" type="button" disabled={!online && !isStaticEdition()} onClick={() => move(index, 1)}>下へ</button>
            <button className="danger-btn" type="button" disabled={!online && !isStaticEdition()} onClick={async () => {
              const response = await staffFetch(`/api/staff/departments/${department.id}`, { method: "DELETE" });
              if (!response.ok) alert((await response.json()).error || "削除できませんでした。");
              await onReload();
            }}>削除</button>
          </div>
        </div>
      ))}
    </section>
  );
}

function CategoryManager({ catalog, online, onReload }: { catalog: Catalog; online: boolean; onReload: () => Promise<void> }) {
  async function rename(id: string, name: string, sortOrder: number) {
    await staffFetch(`/api/staff/categories/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, sortOrder }) });
    await onReload();
  }
  async function move(index: number, delta: number) {
    const ids = catalog.categories.map((item) => item.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    await staffFetch("/api/staff/reorder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "categories", ids }) });
    await onReload();
  }
  return (
    <section className="staff-card">
      <h2>カテゴリの管理</h2>
      <p>最初の画面のボタン名と並び順を変えられます。</p>
      {catalog.categories.map((category, index) => (
        <div className="item-row" key={category.id}>
          <input defaultValue={category.name} onBlur={(e) => rename(category.id, e.target.value, category.sortOrder)} />
          <div className="row">
            <button className="ghost-btn" type="button" disabled={!online && !isStaticEdition()} onClick={() => move(index, -1)}>上へ</button>
            <button className="ghost-btn" type="button" disabled={!online && !isStaticEdition()} onClick={() => move(index, 1)}>下へ</button>
          </div>
        </div>
      ))}
    </section>
  );
}

function FaqManager({ catalog, online, onReload }: { catalog: Catalog; online: boolean; onReload: () => Promise<void> }) {
  const defaultDepartmentId = catalog.departments[0]?.id ?? "";
  const emptyFaq = { id: "", question: "", answer: "", departmentId: defaultDepartmentId, sortOrder: 1, published: true };
  const [form, setForm] = useState(emptyFaq);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await staffFetch(form.id ? `/api/staff/faqs/${form.id}` : "/api/staff/faqs", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setMessage(data.error || "質問を保存できませんでした。");
      return;
    }
    setForm({ ...emptyFaq, departmentId: catalog.departments[0]?.id ?? "" });
    setMessage("保存しました。");
    await onReload();
  }
  function edit(item: FaqItem) {
    setForm({
      id: item.id,
      question: item.question,
      answer: item.answer,
      departmentId: item.departmentId,
      sortOrder: item.sortOrder,
      published: item.published,
    });
    setMessage("");
  }
  return (
    <section className="staff-card">
      <h2>よくある質問の管理</h2>
      <form onSubmit={save}>
        <label className="field">質問<input value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} required /></label>
        <label className="field">答え<textarea value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} required /></label>
        <label className="field">診療科
          <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} required>
            <option value="">選んでください</option>
            {catalog.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
          </select>
        </label>
        <label className="field">表示順<input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} /></label>
        <label className="row"><input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> 公開する</label>
        {message ? <p className="notice">{message}</p> : null}
        <button className="solid-btn" disabled={!online && !isStaticEdition()}>{form.id ? "質問を更新" : "質問を追加"}</button>
      </form>
      {catalog.faqs.map((item) => (
        <div className="item-row" key={item.id}>
          <div>
            <strong>{item.question}</strong>
            <div>{catalog.departments.find((department) => department.id === item.departmentId)?.name ?? "診療科未設定"}　{item.published ? "公開中" : "非公開"}</div>
          </div>
          <div className="row">
            <button className="ghost-btn" type="button" onClick={() => edit(item)}>編集</button>
            <button className="danger-btn" type="button" disabled={!online && !isStaticEdition()} onClick={async () => {
              await staffFetch(`/api/staff/faqs/${item.id}`, { method: "DELETE" });
              await onReload();
            }}>削除</button>
          </div>
        </div>
      ))}
    </section>
  );
}
