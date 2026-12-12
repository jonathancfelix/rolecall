import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";

/**
 * Minimal database interface used by the app.
 *
 * The same query code runs on PGlite (local development, no Docker required)
 * and postgres.js (Supabase / any Postgres in production). All values are
 * passed as bind parameters; no user input is interpolated into SQL.
 */
export interface Queryable {
  query<T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): Promise<T[]>;
}

export interface Db extends Queryable {
  readonly kind: "pglite" | "postgres";
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

class PGliteDb implements Db {
  readonly kind = "pglite" as const;

  constructor(private readonly client: PGlite) {}

  async query<T = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    const result = await this.client.query<T>(text, params);
    return result.rows as T[];
  }

  async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
    return this.client.transaction(async (tx) =>
      fn({
        query: async <U = Record<string, unknown>>(
          text: string,
          params: unknown[] = [],
        ): Promise<U[]> => {
          const result = await tx.query<U>(text, params);
          return result.rows as U[];
        },
      }),
    );
  }

  async close(): Promise<void> {
    await this.client.close();
  }
}

class PostgresDb implements Db {
  readonly kind = "postgres" as const;

  constructor(private readonly sql: postgres.Sql) {}

  async query<T = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    const rows = await this.sql.unsafe(text, params as never[]);
    return rows as unknown as T[];
  }

  async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
    return this.sql.begin(async (tx) =>
      fn({
        query: async <U = Record<string, unknown>>(
          text: string,
          params: unknown[] = [],
        ): Promise<U[]> => {
          const rows = await tx.unsafe(text, params as never[]);
          return rows as unknown as U[];
        },
      }),
    );
  }

  async close(): Promise<void> {
    await this.sql.end({ timeout: 5 });
  }
}

async function bootstrapPGlite(dataDir: string): Promise<PGliteDb> {
  // PGlite creates its own data directory, but not the parent folder.
  if (!/^(memory|idb):\/\//i.test(dataDir)) {
    mkdirSync(path.dirname(path.resolve(dataDir)), { recursive: true });
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite(dataDir);
  await client.waitReady;

  const existing = await client.query<{ rooms: string | null }>(
    "select to_regclass('public.rooms')::text as rooms",
  );

  if (!existing.rows[0]?.rooms) {
    const schemaPath = path.join(process.cwd(), "docs", "schema.sql");
    const schema = readFileSync(schemaPath, "utf8");
    await client.exec(schema);
  }

  return new PGliteDb(client);
}

async function initDb(): Promise<Db> {
  const url = process.env.DATABASE_URL?.trim();

  if (!url) {
    if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
      throw new Error(
        "DATABASE_URL is required in production. Set it to a Supabase/Postgres connection string; the local PGlite fallback is for development only.",
      );
    }

    const dataDir = process.env.PGLITE_PATH?.trim() || ".data/rolecall";
    return bootstrapPGlite(dataDir);
  }

  const hostname = new URL(url).hostname;
  const isLocal =
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";

  const sql = postgres(url, {
    // Supabase (and most hosted Postgres) requires TLS. Keep local Postgres
    // usable without a certificate.
    ssl: isLocal ? false : "require",
    prepare: false,
    // Supabase's transaction pooler does not support query pipelining.
    // postgres.js pipelines by default, which can leave requests hanging.
    max_pipeline: 1,
    // Fail fast instead of letting requests queue forever behind one
    // connection on a warm serverless instance.
    queue_timeout: 20,
    max: 1,
    idle_timeout: 20,
    connect_timeout: 15,
  });

  const existing = await sql.unsafe<{ rooms: string | null }[]>(
    "select to_regclass('public.rooms')::text as rooms",
  );
  if (!existing[0]?.rooms) {
    await sql.end({ timeout: 5 });
    throw new Error(
      "The database schema is missing. Run docs/schema.sql in the Supabase SQL editor (or with psql) before starting the app.",
    );
  }

  return new PostgresDb(sql);
}

const globalForDb = globalThis as typeof globalThis & {
  __rolecallDb?: Promise<Db>;
};

/** Lazily create the process-wide database connection. */
export function getDb(): Promise<Db> {
  if (!globalForDb.__rolecallDb) {
    globalForDb.__rolecallDb = initDb().catch((error) => {
      globalForDb.__rolecallDb = undefined;
      throw error;
    });
  }
  return globalForDb.__rolecallDb;
}

/** Close and forget the connection (used by tests). */
export async function closeDb(): Promise<void> {
  const pending = globalForDb.__rolecallDb;
  globalForDb.__rolecallDb = undefined;
  if (pending) {
    const db = await pending.catch(() => null);
    if (db) await db.close();
  }
}
