"use client";

import { useEffect, useRef, useState } from "react";
import { detectPdfUrl, detectVideoEmbed } from "@/lib/embed";
import {
  flushPendingViews,
  getMedia,
  loadCatalogPreferNetwork,
  newVisitId,
  recordView,
  saveLocalFile,
} from "@/lib/offline";
import { samplePublicFile } from "@/lib/sample-content";
import { appHref, isStaticEdition, readAppPath, withBase } from "@/lib/site";
import type { Catalog, Category, ContentItem } from "@/lib/types";
import { BedIcon, ExamIcon, FaqIcon, HomeIcon, PdfIcon, SurgeryIcon } from "./Icons";

function iconFor(slug: string) {
  if (slug === "exam") return <ExamIcon />;
  if (slug === "admission") return <BedIcon />;
  if (slug === "pdf") return <PdfIcon />;
  if (slug === "faq") return <FaqIcon />;
  return <SurgeryIcon />;
}

function usePath() {
  const [path, setPath] = useState("/");
  useEffect(() => {
    const sync = () => setPath(readAppPath());
    sync();
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);
  const go = (next: string) => {
    if (isStaticEdition()) window.location.hash = next;
    else window.history.pushState({}, "", withBase(next));
    setPath(next);
    window.scrollTo(0, 0);
  };
  return { path, go };
}

export function PortalApp() {
  const { path, go } = usePath();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void flushPendingViews();
    loadCatalogPreferNetwork()
      .then((result) => {
        setCatalog(result.catalog);
        setOffline(result.offline || !navigator.onLine);
      })
      .catch(() => setError("説明の一覧を読み込めませんでした。職員にお声がけください。"));
    const on = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) void flushPendingViews();
    };
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);

  if (error) {
    return (
      <main className="app-shell">
        <div className="wrap">
          <p className="notice">{error}</p>
        </div>
      </main>
    );
  }
  if (!catalog) {
    return (
      <main className="app-shell">
        <div className="wrap">
          <p className="notice">読み込んでいます…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <div className="wrap">
        {offline ? <p className="offline-banner">オフラインで表示しています</p> : null}
        <Screen catalog={catalog} path={path} go={go} offline={offline} />
      </div>
    </main>
  );
}

function Screen({
  catalog,
  path,
  go,
  offline,
}: {
  catalog: Catalog;
  path: string;
  go: (path: string) => void;
  offline: boolean;
}) {
  const parts = path.split("/").filter(Boolean);
  const faqSlug = catalog.categories.find((category) => category.kind === "faq")?.slug ?? "faq";
  if (parts[0] === "faq" && parts[1]) return <FaqScreen catalog={catalog} slug={faqSlug} departmentId={parts[1]} go={go} />;
  if (parts[0] === "faq") return <DepartmentScreen catalog={catalog} slug={faqSlug} go={go} />;
  if (parts[0] === "watch" && parts[1]) return <WatchScreen catalog={catalog} id={parts[1]} go={go} offline={offline} />;
  if (parts[0] === "pdf" && parts[1]) return <PdfScreen catalog={catalog} id={parts[1]} go={go} offline={offline} />;
  if (parts[0] === "c" && parts[1] && parts[2]) {
    const category = findCategory(catalog, parts[1]);
    if (category?.kind === "faq") return <FaqScreen catalog={catalog} slug={parts[1]} departmentId={parts[2]} go={go} />;
    return <ListScreen catalog={catalog} slug={parts[1]} departmentId={parts[2]} go={go} />;
  }
  if (parts[0] === "c" && parts[1]) return <DepartmentScreen catalog={catalog} slug={parts[1]} go={go} />;
  return <HomeScreen catalog={catalog} go={go} />;
}

function HomeScreen({ catalog, go }: { catalog: Catalog; go: (path: string) => void }) {
  const categories = [...catalog.categories].sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <>
      <div className="home-hero">
        <GuideCharacters />
        <h1 className="home-speech">見たいものを押してください</h1>
      </div>
      <div className="menu-grid">
        {categories.map((category, index) => (
          <button
            key={category.id}
            className={`menu-card${index === 0 ? " hero" : ""}`}
            onClick={() => go(`/c/${category.slug}`)}
          >
            {category.publishedCount === 0 ? <span className="badge">準備中</span> : null}
            {iconFor(category.slug)}
            <span className="label">{category.name}</span>
          </button>
        ))}
      </div>
      <div className="staff-link-row">
        <a className="staff-link" href={appHref("/staff")}>
          資料の登録（職員用）
        </a>
      </div>
    </>
  );
}

function findCategory(catalog: Catalog, slug: string): Category | undefined {
  return catalog.categories.find((category) => category.slug === slug);
}

type GuideArt = {
  webp: string;
  png: string;
  alt: string;
  width: number;
  height: number;
};

const HOME_GUIDE: GuideArt = {
  webp: "/images/doctor-nurse.webp",
  png: "/images/doctor-nurse.png",
  alt: "医師と看護師のイラスト",
  width: 536,
  height: 560,
};

const POINTING_GUIDE: GuideArt = {
  webp: "/images/doctor-nurse-pointing.webp",
  png: "/images/doctor-nurse-pointing.png",
  alt: "下を指さしている医師と看護師のイラスト",
  width: 517,
  height: 560,
};

const EXAM_GUIDE: GuideArt = {
  webp: "/images/reception-radiology.webp",
  png: "/images/reception-radiology.png",
  alt: "受付と放射線技師のイラスト",
  width: 453,
  height: 560,
};

const CARE_GUIDE: GuideArt = {
  webp: "/images/pt-pharmacist.webp",
  png: "/images/pt-pharmacist.png",
  alt: "理学療法士と薬剤師のイラスト",
  width: 516,
  height: 560,
};

const ROTATING_GUIDES = [POINTING_GUIDE, EXAM_GUIDE, CARE_GUIDE];

function guideForCategory(category: Category): GuideArt {
  if (category.id === "cat-surgery") return POINTING_GUIDE;
  if (category.id === "cat-exam" || category.id === "cat-faq") return EXAM_GUIDE;
  if (category.id === "cat-admission" || category.id === "cat-pdf") return CARE_GUIDE;
  let hash = 0;
  for (const char of category.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return ROTATING_GUIDES[hash % ROTATING_GUIDES.length];
}

function GuideCharacters({ compact = false, art = HOME_GUIDE }: { compact?: boolean; art?: GuideArt }) {
  return (
    <picture>
      <source srcSet={withBase(art.webp)} type="image/webp" />
      <img
        className={compact ? "home-characters dept-characters" : "home-characters"}
        src={withBase(art.png)}
        alt={art.alt}
        width={art.width}
        height={art.height}
      />
    </picture>
  );
}

function DepartmentScreen({
  catalog,
  slug,
  go,
}: {
  catalog: Catalog;
  slug: string;
  go: (path: string) => void;
}) {
  const category = findCategory(catalog, slug);
  if (!category) return <Missing go={go} />;
  if (category.publishedCount === 0) return <Preparing go={go} title={category.name} />;
  const departments = catalog.departments
    .filter((department) =>
      category.kind === "faq"
        ? catalog.faqs.some((faq) => faq.published && faq.departmentId === department.id)
        : catalog.contents.some(
            (item) => item.categoryId === category.id && item.departmentId === department.id && item.published,
          ),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <>
      <button className="back-btn" onClick={() => go("/")}>
        ＜ 最初の画面にもどる
      </button>
      <h1 className="page-title">{category.name}</h1>
      <div className="home-hero dept-hero">
        <GuideCharacters compact art={guideForCategory(category)} />
        <p className="home-speech">診療科を選んでください</p>
      </div>
      <div className="choice-list">
        {departments.map((department) => (
          <button
            key={department.id}
            className="choice-btn"
            onClick={() => go(`/c/${category.slug}/${department.id}`)}
          >
            <strong>{department.name}</strong>
            <span className="chevron">＞</span>
          </button>
        ))}
      </div>
    </>
  );
}

function ListScreen({
  catalog,
  slug,
  departmentId,
  go,
}: {
  catalog: Catalog;
  slug: string;
  departmentId: string;
  go: (path: string) => void;
}) {
  const category = findCategory(catalog, slug);
  const department = catalog.departments.find((item) => item.id === departmentId);
  if (!category || !department) return <Missing go={go} />;
  const items = catalog.contents
    .filter((item) => item.categoryId === category.id && item.departmentId === department.id && item.published)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <>
      <button className="back-btn" onClick={() => go(`/c/${category.slug}`)}>
        ＜ 診療科を選びなおす
      </button>
      <p className="page-kicker">{category.name}</p>
      <h1 className="page-title">{department.name}</h1>
      <div className="choice-list" style={{ marginTop: 22 }}>
        {items.map((item) => (
          <button
            key={item.id}
            className="choice-btn"
            onClick={() => go(category.kind === "pdf" && item.videoKind === "none" ? `/pdf/${item.id}` : `/watch/${item.id}`)}
          >
            <span>
              <strong>{item.title}</strong>
              {item.description ? <small>{item.description}</small> : null}
            </span>
            <span className="chevron">＞</span>
          </button>
        ))}
      </div>
    </>
  );
}

function WatchScreen({
  catalog,
  id,
  go,
  offline,
}: {
  catalog: Catalog;
  id: string;
  go: (path: string) => void;
  offline: boolean;
}) {
  const item = catalog.contents.find((content) => content.id === id && content.published);
  const department = catalog.departments.find((row) => row.id === item?.departmentId);
  const category = catalog.categories.find((row) => row.id === item?.categoryId);
  if (!item || !department || !category) return <Missing go={go} />;
  if (category.kind === "pdf" && item.videoKind === "none") {
    return <PdfScreen catalog={catalog} id={id} go={go} offline={offline} />;
  }
  return (
    <>
      <button className="back-btn" onClick={() => go(`/c/${category.slug}/${department.id}`)}>
        ＜ 一覧にもどる
      </button>
      <p className="page-kicker">{department.name}</p>
      <h1 className="page-title">{item.title}</h1>
      <p className="page-sub">{item.description}</p>
      <VideoBlock item={item} offline={offline} />
      <div className="stack-actions">
        <PdfAction item={item} offline={offline} />
        <button className="pill-btn" onClick={() => go("/")}>
          <HomeIcon /> 最初の画面にもどる
        </button>
      </div>
    </>
  );
}

function VideoBlock({ item, offline }: { item: ContentItem; offline: boolean }) {
  const [src, setSrc] = useState<string>("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    async function load() {
      const local = await getMedia(`local-video-${item.id}`);
      if (local) {
        objectUrl = URL.createObjectURL(local.blob);
        if (!cancelled) setSrc(objectUrl);
        return;
      }
      if (item.videoKind === "upload" && item.videoFileId) {
        const cached = await getMedia(item.videoFileId);
        if (cached) {
          objectUrl = URL.createObjectURL(cached.blob);
          if (!cancelled) setSrc(objectUrl);
          return;
        }
        const sample = samplePublicFile(item.videoFileId, item.id);
        if (isStaticEdition()) {
          if (sample?.mime.startsWith("video/")) {
            setSrc(withBase(sample.path));
            return;
          }
          setMessage("この動画は、まだこの端末に保存されていません。職員にお声がけください。");
          return;
        }
        if (offline) {
          setMessage("この動画は、まだこの端末に保存されていません。職員にお声がけください。");
          return;
        }
        setSrc(withBase(`/api/media/${item.videoFileId}`));
        return;
      }
      const sampleVideo = samplePublicFile(item.videoFileId, item.id);
      if (sampleVideo?.mime.startsWith("video/")) {
        if (isStaticEdition()) {
          setSrc(withBase(sampleVideo.path));
          return;
        }
        if (offline) {
          setMessage("この動画は、まだこの端末に保存されていません。職員にお声がけください。");
          return;
        }
        setSrc(withBase(sampleVideo.path));
        return;
      }
      if (item.videoKind === "url" && item.videoUrl) {
        if (offline) {
          setMessage("インターネット接続がないため、この外部動画は再生できません。端末に保存された動画をご覧ください。");
          return;
        }
        const embed = detectVideoEmbed(item.videoUrl);
        if (!embed || embed.kind === "unknown") {
          setMessage("この動画のURLを再生できません。職員にお声がけください。");
          return;
        }
        setSrc(embed.src);
        return;
      }
      setMessage("動画は準備中です。");
    }
    load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item, offline]);

  const embed = item.videoKind === "url" && item.videoUrl ? detectVideoEmbed(item.videoUrl) : null;
  const useIframe = Boolean(embed && embed.kind !== "file" && src && !src.startsWith("blob:"));
  const counted = useRef(false);
  const visitId = useRef("");

  useEffect(() => {
    counted.current = false;
    visitId.current = newVisitId();
  }, [item.id]);

  useEffect(() => {
    if (!useIframe || !src || counted.current) return;
    counted.current = true;
    if (!visitId.current) visitId.current = newVisitId();
    void recordView(item.id, visitId.current);
  }, [useIframe, src, item.id]);

  if (message) return <p className="notice">{message}</p>;
  if (!src) return <div className="player-wrap" />;
  return (
    <div className="player-wrap">
      {useIframe ? (
        <iframe src={src} title={item.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
      ) : (
        <video
          src={src}
          controls
          playsInline
          preload="metadata"
          onPlay={() => {
            if (counted.current) return;
            counted.current = true;
            if (!visitId.current) visitId.current = newVisitId();
            void recordView(item.id, visitId.current);
          }}
        />
      )}
    </div>
  );
}

function PdfAction({ item, offline }: { item: ContentItem; offline: boolean }) {
  const [href, setHref] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let objectUrl = "";
    async function load() {
      const local = await getMedia(`local-pdf-${item.id}`);
      if (local) {
        objectUrl = URL.createObjectURL(local.blob);
        setHref(objectUrl);
        setReady(true);
        return;
      }
      if (item.pdfKind === "upload" && item.pdfFileId) {
        const cached = await getMedia(item.pdfFileId);
        if (cached) {
          objectUrl = URL.createObjectURL(cached.blob);
          setHref(objectUrl);
          setReady(true);
          return;
        }
        if (isStaticEdition()) {
          const sample = samplePublicFile(item.pdfFileId, item.id);
          if (sample?.mime === "application/pdf") setHref(withBase(sample.path));
          setReady(true);
          return;
        }
        if (!offline) {
          setHref(withBase(`/api/media/${item.pdfFileId}`));
          setReady(true);
          return;
        }
      }
      if (item.pdfKind === "url" && item.pdfUrl && !offline) {
        const url = detectPdfUrl(item.pdfUrl);
        if (url) {
          setHref(url);
          setReady(true);
          return;
        }
      }
      setReady(true);
    }
    load();
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item, offline]);

  if (!ready) return <div className="pill-btn muted">PDFの資料を確認しています</div>;
  if (!href) {
    if (offline && item.pdfKind === "url") {
      return <div className="pill-btn muted">インターネット接続がないため、外部のPDFは開けません</div>;
    }
    return <div className="pill-btn muted">PDFの資料は準備中です</div>;
  }
  return (
    <a className="pill-btn" href={href} target="_blank" rel="noreferrer">
      PDFの資料を見る
    </a>
  );
}

function PdfScreen({
  catalog,
  id,
  go,
  offline,
}: {
  catalog: Catalog;
  id: string;
  go: (path: string) => void;
  offline: boolean;
}) {
  const item = catalog.contents.find((content) => content.id === id && content.published);
  const department = catalog.departments.find((row) => row.id === item?.departmentId);
  const category = catalog.categories.find((row) => row.id === item?.categoryId);
  const [href, setHref] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!item) return;
    let objectUrl = "";
    async function load() {
      const local = await getMedia(`local-pdf-${item!.id}`);
      if (local) {
        objectUrl = URL.createObjectURL(local.blob);
        setHref(objectUrl);
        return;
      }
      if (item!.pdfKind === "upload" && item!.pdfFileId) {
        const cached = await getMedia(item!.pdfFileId);
        if (cached) {
          objectUrl = URL.createObjectURL(cached.blob);
          setHref(objectUrl);
          return;
        }
        if (isStaticEdition()) {
          const sample = samplePublicFile(item!.pdfFileId, item!.id);
          if (sample?.mime === "application/pdf") {
            setHref(withBase(sample.path));
            return;
          }
          setMessage("このPDFは、まだこの端末に保存されていません。職員にお声がけください。");
          return;
        }
        if (offline) {
          setMessage("このPDFは、まだこの端末に保存されていません。職員にお声がけください。");
          return;
        }
        setHref(withBase(`/api/media/${item!.pdfFileId}`));
        return;
      }
      if (item!.pdfKind === "url" && item!.pdfUrl) {
        if (offline) {
          setMessage("インターネット接続がないため、この外部PDFは開けません。端末に保存された資料をご覧ください。");
          return;
        }
        setHref(detectPdfUrl(item!.pdfUrl) ?? "");
        return;
      }
      setMessage("PDFの資料は準備中です");
    }
    load();
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item, offline]);

  if (!item || !department || !category) return <Missing go={go} />;
  return (
    <>
      <button className="back-btn" onClick={() => go(`/c/${category.slug}/${department.id}`)}>
        ＜ 一覧にもどる
      </button>
      <p className="page-kicker">{department.name}</p>
      <h1 className="page-title">{item.title}</h1>
      <p className="page-sub">{item.description}</p>
      {message ? <p className="notice">{message}</p> : null}
      {href ? (
        <object className="pdf-frame" data={href} type="application/pdf" aria-label={item.title}>
          <p className="notice">この端末ではPDFを画面内に表示できません。「PDFの資料を見る」を押してください。</p>
        </object>
      ) : null}
      <div className="stack-actions">
        {href ? (
          <a className="pill-btn" href={href} target="_blank" rel="noreferrer">
            PDFの資料を見る
          </a>
        ) : (
          <div className="pill-btn muted">PDFの資料は準備中です</div>
        )}
        <button className="pill-btn" onClick={() => go("/")}>
          <HomeIcon /> 最初の画面にもどる
        </button>
      </div>
    </>
  );
}

function FaqScreen({
  catalog,
  slug,
  departmentId,
  go,
}: {
  catalog: Catalog;
  slug: string;
  departmentId: string;
  go: (path: string) => void;
}) {
  const category = findCategory(catalog, slug);
  const department = catalog.departments.find((item) => item.id === departmentId);
  const faqs = catalog.faqs
    .filter((item) => item.published && item.departmentId === departmentId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const [open, setOpen] = useState<string>("");
  if (!category || !department) return <Missing go={go} />;
  if (faqs.length === 0) return <Preparing go={go} title={category.name} />;
  return (
    <>
      <button className="back-btn" onClick={() => go(`/c/${category.slug}`)}>
        ＜ 診療科を選びなおす
      </button>
      <p className="page-kicker">{category.name}</p>
      <h1 className="page-title">{department.name}</h1>
      <p className="page-sub">知りたい質問を押してください</p>
      {faqs.map((item) => (
        <div className="faq-card" key={item.id}>
          <button onClick={() => setOpen(open === item.id ? "" : item.id)}>{item.question}</button>
          {open === item.id ? <p>{item.answer}</p> : null}
        </div>
      ))}
    </>
  );
}

function Preparing({ go, title }: { go: (path: string) => void; title: string }) {
  return (
    <>
      <button className="back-btn" onClick={() => go("/")}>
        ＜ 最初の画面にもどる
      </button>
      <h1 className="page-title">{title}</h1>
      <p className="notice">準備中です。もうしばらくお待ちください。</p>
    </>
  );
}

function Missing({ go }: { go: (path: string) => void }) {
  return (
    <>
      <button className="back-btn" onClick={() => go("/")}>
        ＜ 最初の画面にもどる
      </button>
      <p className="notice">このページは見つかりませんでした。</p>
    </>
  );
}

export async function attachLocalOverride(contentId: string, role: "video" | "pdf", file: File) {
  return saveLocalFile(contentId, role, file);
}
