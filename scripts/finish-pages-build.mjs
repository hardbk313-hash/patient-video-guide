import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const out = path.join(process.cwd(), "pages-dist");
const base = "/patient-video-guide";

async function rewriteCss() {
  const assets = path.join(out, "assets");
  const { readdir: readAssets } = await import("node:fs/promises");
  for (const file of await readAssets(assets)) {
    if (!file.endsWith(".css")) continue;
    const full = path.join(assets, file);
    const css = await readFile(full, "utf8");
    await writeFile(full, css.replaceAll('url("/', `url("${base}/`).replaceAll("url('/", `url('${base}/`));
  }
}

const manifest = {
  name: "患者さん向け説明",
  short_name: "説明動画",
  description: "手術・検査・入院の説明動画と資料を、院内の端末でご覧いただけます。",
  start_url: `${base}/`,
  scope: `${base}/`,
  display: "standalone",
  orientation: "any",
  background_color: "#F7F9FA",
  theme_color: "#1A6065",
  lang: "ja",
  icons: [
    { src: `${base}/icons/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
    { src: `${base}/icons/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any maskable" },
  ],
};

const { readdir } = await import("node:fs/promises");
const assetFiles = (await readdir(path.join(out, "assets"))).map((file) => `${base}/assets/${file}`);

const sw = `const BASE = ${JSON.stringify(base)};
const SHELL = "patient-video-guide-shell-v4";
const PRECACHE = ${JSON.stringify([
  `${base}/`,
  `${base}/index.html`,
  `${base}/manifest.webmanifest`,
  `${base}/icons/icon-192.png`,
  `${base}/icons/icon-512.png`,
  `${base}/icons/apple-touch-icon.png`,
  `${base}/fonts/NotoSansJP.ttf`,
  `${base}/seed/sample.mp4`,
  `${base}/seed/sample-mri.mp4`,
  `${base}/seed/sample-admission.mp4`,
  `${base}/seed/sample-surgery-notes.pdf`,
  `${base}/images/doctor-nurse.webp`,
  `${base}/images/doctor-nurse.png`,
  `${base}/images/doctor-nurse-pointing.webp`,
  `${base}/images/doctor-nurse-pointing.png`,
  `${base}/images/pt-pharmacist.webp`,
  `${base}/images/pt-pharmacist.png`,
  `${base}/images/reception-radiology.webp`,
  `${base}/images/reception-radiology.png`,
  ...assetFiles,
])};

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(PRECACHE).catch(() => undefined)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== SHELL).map((key) => caches.delete(key)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE + "/")) return;
  event.respondWith(
    caches.open(SHELL).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const fresh = await fetch(request);
        if (fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      } catch (error) {
        if (request.mode === "navigate") {
          const fallback = await cache.match(BASE + "/index.html") || await cache.match(BASE + "/");
          if (fallback) return fallback;
        }
        return cached || Response.error();
      }
    }),
  );
});
`;

const notFound = `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <title>患者さん向け説明</title>
    <script>
      const base = "/patient-video-guide";
      const path = location.pathname.startsWith(base) ? location.pathname.slice(base.length) || "/" : "/";
      location.replace(base + "/" + (location.hash || ("#" + path)));
    </script>
  </head>
  <body></body>
</html>
`;

await rewriteCss();
await writeFile(path.join(out, "manifest.webmanifest"), JSON.stringify(manifest, null, 2));
await writeFile(path.join(out, "sw.js"), sw);
await writeFile(path.join(out, "404.html"), notFound);
await writeFile(path.join(out, ".nojekyll"), "");
