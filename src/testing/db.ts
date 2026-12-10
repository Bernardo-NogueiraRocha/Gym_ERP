import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import dotenv from 'dotenv';

import * as schema from '@/db/schema';

// Matches the pattern of the other db scripts (`seed.ts`, `test-conn.ts`):
// `.env.local` may provide TEST_DATABASE_URL so `npm test` picks it up.
dotenv.config({ path: '.env.local' });

/**
 * Helpers for integration tests that run against a disposable PostgreSQL
 * database. Tests never read `DATABASE_URL`: they run only when
 * `TEST_DATABASE_URL` is set, so `npm test` stays hermetic.
 *
 * Setup: `npm run test:db:setup` creates the database and pushes the Drizzle
 * schema. See docs/development/testing.md.
 */

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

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
  // Heuristic safety net: never wipe a database that is also the app's
  // DATABASE_URL, in case someone points TEST_DATABASE_URL at it by mistake.
  if (
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL === TEST_DATABASE_URL
  ) {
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

/** Closes the shared client so the test process can exit. */
export async function closeTestDatabase(): Promise<void> {
  await client?.end({ timeout: 5 });
  client = undefined;
}
