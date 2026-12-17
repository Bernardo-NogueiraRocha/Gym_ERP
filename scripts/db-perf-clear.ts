/**
 * Drops the disposable performance-testing database created by
 * `npm run db:perf:setup`.
 *
 * Defaults to `postgresql://postgres:postgrespassword@localhost:5432/gym_erp_perf`
 * (or PERF_DATABASE_URL). Use `--url <url>` to target another database.
 *
 * Safety: refuses non-local hosts and any database whose name does not contain
 * "perf" (the check is case-insensitive), so it cannot accidentally drop the
 * development or production database. Pass `--allow-non-local` only when you
 * intentionally want to drop a remote database whose name contains "perf".
 */
import postgres from 'postgres';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'postgres']);

function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const [key, inline] = arg.slice(2).split('=');
    if (inline !== undefined) {
      args[key] = inline;
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      args[key] = argv[i + 1];
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));

if (args.help) {
  console.log(`Usage: npm run db:perf:clear -- [options]

Drops the disposable performance-testing database (destructive, cannot be undone).

Options:
  --url <url>        Database URL to drop (default: PERF_DATABASE_URL or
                     postgresql://postgres:postgrespassword@localhost:5432/gym_erp_perf)
  --allow-non-local  Allow dropping a database on a non-local host (the database
                     name must still contain "perf")
  --help             Show this help`);
  process.exit(0);
}

const targetUrl =
  (typeof args.url === 'string' && args.url) ||
  process.env.PERF_DATABASE_URL ||
  'postgresql://postgres:postgrespassword@localhost:5432/gym_erp_perf';

function validateTarget(urlString: string) {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    console.error('Invalid database URL.');
    process.exit(1);
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    console.error('Expected a postgres:// or postgresql:// URL.');
    process.exit(1);
  }

  const host = url.hostname;
  const dbName = url.pathname.replace(/^\/+|\/+$/g, '');
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    console.error(`Refusing unsafe database name "${dbName}".`);
    process.exit(1);
  }

  if (!/perf/i.test(dbName)) {
    console.error(
      `Refusing to drop database "${dbName}": the name must contain "perf" so the development/production database cannot be targeted by accident.`,
    );
    process.exit(1);
  }

  if (!LOCAL_HOSTS.has(host) && !args['allow-non-local']) {
    console.error(
      `Refusing to drop non-local database ${host}/${dbName}. Use a local disposable database, or pass --allow-non-local if you really mean it.`,
    );
    process.exit(1);
  }

  return { url, host, dbName };
}

async function dropDatabase(url: URL, dbName: string) {
  const adminUrl = new URL(url.toString());
  adminUrl.pathname = '/postgres';
  const admin = postgres(adminUrl.toString(), {
    max: 1,
    connect_timeout: 10,
    onnotice: () => {},
  });

  try {
    const existing = await admin`
      SELECT 1 FROM pg_database WHERE datname = ${dbName}
    `;
    if (existing.length === 0) {
      console.log(`Database "${dbName}" does not exist; nothing to drop.`);
      return;
    }

    await admin.unsafe(`DROP DATABASE "${dbName}" WITH (FORCE)`);
    console.log(`Dropped database "${dbName}".`);
  } finally {
    await admin.end({ timeout: 5 });
  }
}

const { url, host, dbName } = validateTarget(targetUrl);
console.log(`Dropping performance database ${host}/${dbName}…`);

dropDatabase(url, dbName).catch((error) => {
  console.error(
    'Failed to drop performance database:',
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
