export type EmbedKind = "youtube" | "drive" | "vimeo" | "file" | "unknown";

export type EmbedInfo = {
  kind: EmbedKind;
  src: string;
  original: string;
};

function safeHttps(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

export function detectVideoEmbed(raw: string): EmbedInfo | null {
  const url = safeHttps(raw);
  if (!url) return null;
  const host = url.hostname.replace(/^www\./, "").toLowerCase();

  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0];
    if (id && /^[\w-]{6,}$/.test(id)) {
      return { kind: "youtube", src: `https://www.youtube.com/embed/${id}`, original: raw };
    }
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    let id = url.searchParams.get("v") ?? "";
    if (!id && (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live")) id = parts[1] ?? "";
    if (id && /^[\w-]{6,}$/.test(id)) {
      return { kind: "youtube", src: `https://www.youtube.com/embed/${id}`, original: raw };
    }
  }
  if (host === "drive.google.com") {
    const match = url.pathname.match(/\/file\/d\/([^/]+)/);
    const id = match?.[1] ?? url.searchParams.get("id") ?? "";
    if (id && /^[\w-]+$/.test(id)) {
      return { kind: "drive", src: `https://drive.google.com/file/d/${id}/preview`, original: raw };
    }
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    const id = host === "player.vimeo.com" ? parts[1] ?? parts[0] : parts[0];
    if (id && /^\d+$/.test(id)) {
      return { kind: "vimeo", src: `https://player.vimeo.com/video/${id}`, original: raw };
    }
  }
  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url.pathname) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(raw)) {
    return { kind: "file", src: url.toString(), original: raw };
  }
  return { kind: "unknown", src: url.toString(), original: raw };
}

export function detectPdfUrl(raw: string): string | null {
  const url = safeHttps(raw);
  if (!url) return null;
  return url.toString();
}

export function isAllowedMediaUrl(raw: string): boolean {
  return safeHttps(raw) !== null;
}
