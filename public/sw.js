const SHELL = "patient-guide-shell-v4";
const MEDIA = "patient-guide-media-v1";
const PRECACHE = [
  "/",
  "/staff",
  "/faq",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/fonts/NotoSansJP.ttf",
  "/images/doctor-nurse.webp",
  "/images/doctor-nurse.png",
  "/images/doctor-nurse-pointing.webp",
  "/images/doctor-nurse-pointing.png",
  "/images/pt-pharmacist.webp",
  "/images/pt-pharmacist.png",
  "/images/reception-radiology.webp",
  "/images/reception-radiology.png",
  "/seed/sample.mp4",
  "/seed/sample-mri.mp4",
  "/seed/sample-admission.mp4",
  "/seed/sample-surgery-notes.pdf",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => cache.addAll(PRECACHE).catch(() => undefined)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== SHELL && key !== MEDIA).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

function parseRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  let start = match[1] === "" ? NaN : Number(match[1]);
  let end = match[2] === "" ? NaN : Number(match[2]);
  if (Number.isNaN(start) && Number.isNaN(end)) return null;
  if (Number.isNaN(start)) {
    start = Math.max(size - end, 0);
    end = size - 1;
  } else if (Number.isNaN(end)) {
    end = size - 1;
  }
  if (start < 0 || end < start || start >= size) return null;
  return { start, end: Math.min(end, size - 1) };
}

async function mediaResponse(request) {
  const cache = await caches.open(MEDIA);
  const cached = await cache.match(request.url, { ignoreSearch: true });
  if (cached) {
    const buffer = await cached.arrayBuffer();
    const range = parseRange(request.headers.get("range"), buffer.byteLength);
    const type = cached.headers.get("Content-Type") || "application/octet-stream";
    if (!range) {
      return new Response(buffer, {
        status: 200,
        headers: {
          "Content-Type": type,
          "Content-Length": String(buffer.byteLength),
          "Accept-Ranges": "bytes",
        },
      });
    }
    const slice = buffer.slice(range.start, range.end + 1);
    return new Response(slice, {
      status: 206,
      headers: {
        "Content-Type": type,
        "Content-Length": String(slice.byteLength),
        "Content-Range": `bytes ${range.start}-${range.end}/${buffer.byteLength}`,
        "Accept-Ranges": "bytes",
      },
    });
  }
  try {
    const fresh = await fetch(request);
    if (fresh.ok && fresh.status === 200 && !request.headers.get("range")) {
      cache.put(request.url, fresh.clone());
    }
    return fresh;
  } catch (error) {
    return new Response("offline", { status: 503 });
  }
}

async function catalogResponse(request) {
  const cache = await caches.open(SHELL);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) cache.put("/api/catalog", fresh.clone());
    return fresh;
  } catch (error) {
    const cached = await cache.match("/api/catalog");
    if (cached) return cached;
    return new Response(JSON.stringify({ error: "offline" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}

async function shellResponse(request) {
  const cache = await caches.open(SHELL);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) cache.put(request, fresh.clone());
    return fresh;
  } catch (error) {
    const cached = (await cache.match(request)) || (await cache.match("/"));
    if (cached) return cached;
    return new Response("オフラインです", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/api/media/")) {
    event.respondWith(mediaResponse(request));
    return;
  }
  if (url.pathname === "/api/catalog") {
    event.respondWith(catalogResponse(request));
    return;
  }
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(shellResponse(request));
    return;
  }

  event.respondWith(
    caches.open(SHELL).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const fresh = await fetch(request);
        if (fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      } catch (error) {
        return cached || Response.error();
      }
    }),
  );
});
