export const VIDEO_MIMES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
export const PDF_MIMES = new Set(["application/pdf"]);
export const MAX_VIDEO_BYTES = 80 * 1024 * 1024;
export const MAX_PDF_BYTES = 20 * 1024 * 1024;

export function mimeFromName(name: string, fallback: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return fallback;
}
