import assert from 'node:assert/strict';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import dotenv from 'dotenv';

import * as schema from '@/db/schema';

// Matches the pattern of the other db scripts (`seed.ts`, `test-conn.ts`):
// `.env.local` may provide TEST_DATABASE_URL so `npm test` picks it up.
dotenv.config({ path: '.env.local' });

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

/**
 * Integration tests redirect the app's `getDb()` to the disposable test
 * database in-process: `src/db/index.ts` reads DATABASE_URL lazily, so this
 * must run before any module that touches `@/db` is called. Keep `@/testing/db`
 * as the first import in integration test files.
 */
const originalDatabaseUrl = process.env.DATABASE_URL;

if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

export const hasTestDatabase = Boolean(TEST_DATABASE_URL);

/**
 * Pass as the `skip` option of `test()` / `describe()`: tests are skipped with
 * a reason when no test database is configured instead of failing.
 */
export const skipWithoutTestDatabase: string | false = hasTestDatabase
  ? false
  : 'TEST_DATABASE_URL is not set; run `npm run test:db:setup` and point TEST_DATABASE_URL at the disposable test database.';

let client: postgres.Sql | undefined;

/** Raw `postgres` client for setup, truncation, and error-code assertions. */
export function getTestClient(): postgres.Sql {
  if (!TEST_DATABASE_URL) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Integration tests require a disposable test database.',
    );
  }

  client ??= postgres(TEST_DATABASE_URL, {
    prepare: false,
    max: 1,
    idle_timeout: 20,
    connect_timeout: 10,
  });

  return client;
}

/** Drizzle instance wired to the test database, matching `src/db/index.ts`. */
export function getTestDb() {
  return drizzle(getTestClient(), { schema });
}

/**
 * Deletes every row in every public table. TRUNCATE ... CASCADE handles FK
 * order and is fast enough to run before each integration test.
 */
export async function truncateAllTables(): Promise<void> {
  // Heuristic safety net: never wipe a database that is also the app's real
  // DATABASE_URL (compared before the in-process test override above), in case
  // someone points TEST_DATABASE_URL at the development or production database.
  if (originalDatabaseUrl && originalDatabaseUrl === TEST_DATABASE_URL) {
    throw new Error(
      'Refusing to truncate: TEST_DATABASE_URL and DATABASE_URL are the same database.',
    );
  }

  const sql = getTestClient();

  const tables = await sql`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename NOT LIKE '\\_%'
  `;

  if (tables.length === 0) return;

  const tableList = tables
    .map((row) => `"${row.tablename}"`)
    .join(', ');

  await sql.unsafe(`TRUNCATE ${tableList} CASCADE`);
}

/**
 * Closes every open postgres client (the test helper's and the app's cached
 * `getDb()` client) so the test process can exit immediately instead of
 * waiting for the app client's 20s `idle_timeout`.
 */
export async function closeTestDatabase(): Promise<void> {
  const appClient = (
    globalThis as { db?: { $client?: postgres.Sql } }
  ).db?.$client;
  if (appClient) {
    await appClient.end({ timeout: 5 });
  }
  (globalThis as { db?: unknown }).db = undefined;

  await client?.end({ timeout: 5 });
  client = undefined;
}

/**
 * Walks the error cause chain (drizzle wraps driver errors in
 * `DrizzleQueryError`) and returns the first SQLSTATE-style code found.
 */
export function findPgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  while (current instanceof Error) {
    const code = (current as { code?: unknown }).code;
    if (
      typeof code === 'string' &&
      /^[0-9A-Z]{5}$/.test(code)
    ) {
      return code;
    }
    current = (current as { cause?: unknown }).cause;
  }

  return undefined;
}

/** Asserts the promise rejects with the given Postgres error code. */
export async function rejectsWithPgCode(
  promise: Promise<unknown>,
  expectedCode: string,
): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.equal(findPgErrorCode(error), expectedCode);
    return true;
  });
}

