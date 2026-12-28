import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.join(root, "static-site"),
  base: "/patient-video-guide/",
  publicDir: path.join(root, "public"),
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.join(root, "src"),
    },
  },
  define: {
    "process.env.NEXT_PUBLIC_STATIC_EXPORT": JSON.stringify("1"),
    "process.env.NEXT_PUBLIC_BASE_PATH": JSON.stringify("/patient-video-guide"),
  },
  build: {
    outDir: path.join(root, "pages-dist"),
    emptyOutDir: true,
  },
});
