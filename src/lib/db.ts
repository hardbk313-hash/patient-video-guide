import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import {
  INIT_MIGRATION_NAME,
  INIT_SQL,
  STAFF_AUTH_MIGRATION_NAME,
  STAFF_AUTH_SQL,
  UPLOAD_STORAGE_MIGRATION_NAME,
  UPLOAD_STORAGE_SQL,
  VIEW_COUNT_MIGRATION_NAME,
  VIEW_COUNT_SQL,
  FAQ_DEPARTMENT_MIGRATION_NAME,
  FAQ_DEPARTMENT_SQL,
  SAMPLE_CONTENTS_MIGRATION_NAME,
  SAMPLE_CONTENTS_SQL,
} from "./schema-sql";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbLocal?: Promise<PGlite>;
  dbReady?: Promise<void>;
};

async function ensurePostgresSchema(): Promise<void> {
  cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
  const client = await cache.dbPool.connect();
  try {
    await client.query("select pg_advisory_lock(7272741)");
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const pending = [
      { name: INIT_MIGRATION_NAME, sql: INIT_SQL },
      { name: STAFF_AUTH_MIGRATION_NAME, sql: STAFF_AUTH_SQL },
      { name: VIEW_COUNT_MIGRATION_NAME, sql: VIEW_COUNT_SQL },
      { name: UPLOAD_STORAGE_MIGRATION_NAME, sql: UPLOAD_STORAGE_SQL },
      { name: FAQ_DEPARTMENT_MIGRATION_NAME, sql: FAQ_DEPARTMENT_SQL },
      { name: SAMPLE_CONTENTS_MIGRATION_NAME, sql: SAMPLE_CONTENTS_SQL },
    ];
    for (const migration of pending) {
      const done = await client.query<{ name: string }>("select name from schema_migrations where name = $1", [
        migration.name,
      ]);
      if (done.rows.length > 0) continue;
      await client.query("begin");
      try {
        await client.query(migration.sql);
        await client.query("insert into schema_migrations (name) values ($1) on conflict (name) do nothing", [
          migration.name,
        ]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    await client.query("select pg_advisory_unlock(7272741)").catch(() => undefined);
    client.release();
  }
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    cache.dbReady ??= ensurePostgresSchema().catch((error: unknown) => {
      cache.dbReady = undefined;
      throw error;
    });
    await cache.dbReady;
    return (await cache.dbPool.query(text, params)).rows as T[];
  }
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set: declare the database in cursor-app.json and publish again");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name),
    );
    const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
      done.add(file);
    }
    const embedded = [
      { name: INIT_MIGRATION_NAME, sql: INIT_SQL },
      { name: STAFF_AUTH_MIGRATION_NAME, sql: STAFF_AUTH_SQL },
      { name: VIEW_COUNT_MIGRATION_NAME, sql: VIEW_COUNT_SQL },
      { name: UPLOAD_STORAGE_MIGRATION_NAME, sql: UPLOAD_STORAGE_SQL },
      { name: FAQ_DEPARTMENT_MIGRATION_NAME, sql: FAQ_DEPARTMENT_SQL },
      { name: SAMPLE_CONTENTS_MIGRATION_NAME, sql: SAMPLE_CONTENTS_SQL },
    ];
    for (const migration of embedded) {
      if (done.has(migration.name)) continue;
      await db.transaction(async (tx) => {
        await tx.exec(migration.sql);
        await tx.query("insert into schema_migrations (name) values ($1)", [migration.name]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
