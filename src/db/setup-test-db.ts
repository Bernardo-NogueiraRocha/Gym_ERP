/**
 * Creates the disposable integration-test database and pushes the Drizzle
 * schema into it. Safe to re-run: the database is created only when missing,
 * and `drizzle-kit push --force` reconciles the schema without asking.
 *
 * Usage: set TEST_DATABASE_URL (see .env.example), then `npm run test:db:setup`.
 * The database named by TEST_DATABASE_URL is dropped-and-recreated only by
 * hand; this script never deletes data from any other database.
 */
import { spawnSync } from 'node:child_process';
import postgres from 'postgres';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const testUrl = process.env.TEST_DATABASE_URL;

if (!testUrl) {
  console.error(
    'TEST_DATABASE_URL is not set. Copy the example from .env.example into .env.local and point it at a disposable database.',
  );
  process.exit(1);
}

const dbName = new URL(testUrl).pathname.replace(/^\/+|\/+$/g, '');
if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
  console.error(`Refusing to use the test database name "${dbName}": expected letters, digits, or underscores.`);
  process.exit(1);
}

// Connect to the server-level maintenance database to create the test DB.
const serverUrl = new URL(testUrl);
serverUrl.pathname = '/postgres';

const client = postgres(serverUrl.toString(), { max: 1 });

async function createTestDatabase(): Promise<void> {
  try {
    const existing = await client`
      SELECT 1 FROM pg_database WHERE datname = ${dbName}
    `;

    if (existing.length === 0) {
      await client.unsafe(`CREATE DATABASE "${dbName}"`);
      console.log(`✅ Created test database "${dbName}".`);
    } else {
      console.log(`ℹ️ Test database "${dbName}" already exists; reusing it.`);
    }
  } finally {
    await client.end({ timeout: 5 });
  }
}

function pushSchema(): number {
  console.log('Pushing Drizzle schema to the test database…');

  const result = spawnSync('npx', ['drizzle-kit', 'push', '--force'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: testUrl },
  });

  return result.status ?? 1;
}

async function main() {
  await createTestDatabase();
  const exitCode = pushSchema();

  if (exitCode === 0) {
    console.log(`\nTest database ready: TEST_DATABASE_URL=${testUrl}`);
    console.log(
      'Copy the line above into .env.local so `npm test` runs the integration tests.',
    );
  }

  process.exit(exitCode);
}

main().catch((error) => {
  console.error('❌ Test database setup failed:', error);
  process.exit(1);
});
