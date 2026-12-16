import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

function getDatabaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL environment variable is missing. Set it in .env.local or in the deployment environment.',
    );
  }

  return url;
}

function getPoolMax(): number {
  const configured = Number(process.env.DB_POOL_MAX);
  if (Number.isInteger(configured) && configured > 0) {
    return Math.min(configured, 20);
  }

  // Keep Vercel's pool tiny so concurrent instances cannot exhaust Supabase's
  // pooler, but use at least 2: with max:1, postgres.js can pipeline queued
  // queries on one connection, which stalls against a transaction pooler when
  // Promise.all() or concurrent requests overlap. Long-lived local processes
  // can safely use a slightly larger pool for parallel page queries.
  return process.env.VERCEL ? 2 : 4;
}

function shouldPrepareStatements(url: string): boolean {
  const configured = process.env.DB_PREPARE;
  if (configured === 'true') return true;
  if (configured === 'false') return false;

  try {
    // Supabase's transaction pooler (port 6543) does not support prepared
    // statements; direct and session-pooler connections (5432 / local Postgres)
    // do.
    return new URL(url).port !== '6543';
  } catch {
    return false;
  }
}

function createDatabase() {
  const url = getDatabaseUrl();
  const client = postgres(url, {
    prepare: shouldPrepareStatements(url),
    max: getPoolMax(),
    // The schema only uses built-in Postgres types. Skipping postgres.js's
    // per-connection type introspection saves a round-trip on cold starts.
    fetch_types: false,
    idle_timeout: 20,
    connect_timeout: 10,
  });

  return drizzle(client, { schema });
}

type Database = ReturnType<typeof createDatabase>;

// Cached on globalThis so hot-reloads and repeated imports reuse one pool.
const globalForDb = globalThis as unknown as {
  db: Database | undefined;
};

export function getDb() {
  // Created lazily: importing this module must not require DATABASE_URL, so
  // builds and unrelated routes keep working without database credentials.
  globalForDb.db ??= createDatabase();
  return globalForDb.db;
}
