import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/api/catalog": ["./seed/**/*", "./public/seed/**/*", "./migrations/**/*"],
    "/api/staff/catalog": ["./seed/**/*", "./public/seed/**/*", "./migrations/**/*"],
    "/api/media/[id]": ["./seed/**/*", "./public/seed/**/*"],
    "/api/staff/login": ["./migrations/**/*"],
    "/api/staff/session": ["./migrations/**/*"],
    "/api/staff/password": ["./migrations/**/*"],
    "/api/items/[id]/view": ["./seed/**/*", "./public/seed/**/*", "./migrations/**/*"],
    "/api/health": ["./migrations/**/*"],
  },
  webpack: (config) => {
    config.resolve.alias["@"] = path.join(root, "src");
    return config;
  },
};

export default nextConfig;
