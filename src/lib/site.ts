export function isStaticEdition(): boolean {
  return process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";
}

export function basePath(): string {
  return (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
}

export function withBase(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  const base = basePath();
  if (!base) return path;
  if (path === "/") return `${base}/`;
  return `${base}${path}`;
}

export function appHref(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (!isStaticEdition()) return withBase(normalized);
  return `${withBase("/")}#${normalized}`;
}

export function readAppPath(): string {
  if (typeof window === "undefined") return "/";
  if (isStaticEdition()) {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash || hash === "/") return "/";
    return hash.startsWith("/") ? hash : `/${hash}`;
  }
  let path = window.location.pathname || "/";
  const base = basePath();
  if (base && (path === base || path.startsWith(`${base}/`))) {
    path = path.slice(base.length) || "/";
  }
  return path;
}
