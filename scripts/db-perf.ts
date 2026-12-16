/**
 * Read-only database performance benchmark for Gym ERP.
 *
 * Measures:
 *  1. Cold connection + first-query time (TCP/TLS/auth overhead).
 *  2. Warm round-trip latency (`SELECT 1`).
 *  3. The real Drizzle query functions used by the pages.
 *  4. Round-trip amplification of the current page query chains.
 *  5. Single-connection vs small-pool parallel query latency.
 *  6. EXPLAIN (ANALYZE, BUFFERS) plans for hot queries.
 *  7. Index coverage audit + missing index DDL suggestions.
 *  8. Table sizes / row estimates.
 *
 * Usage:
 *   npm run db:perf                          (uses DATABASE_URL)
 *   npm run db:perf -- --url <url>           (override target)
 *   npm run db:perf -- --rounds 20 --no-explain --json
 *
 * This script never writes to the database: every statement is SELECT or
 * EXPLAIN ANALYZE on a SELECT. Credentials are never printed.
 */
import postgres from 'postgres';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

type Args = Record<string, string | boolean>;

function parseArgs(argv: string[]): Args {
  const args: Args = {};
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
  console.log(`Usage: npm run db:perf -- [options]

Options:
  --url <url>       Database URL to benchmark (default: DATABASE_URL)
  --rounds <n>      Timed iterations per scenario (default: 20 locally,
                    auto-reduced to 3 when warm RTT > 50 ms unless specified)
  --cold <n>        Fresh connection attempts to time (default: 2)
  --no-explain      Skip EXPLAIN ANALYZE query plan checks
  --progress        Print each scenario as it starts (useful for slow links)
  --json            Print a JSON report only (progress goes to stderr)
  --help            Show this help`);
  process.exit(0);
}

const targetUrl =
  ((typeof args.url === 'string' && args.url) || process.env.DATABASE_URL) ?? '';
if (!targetUrl) {
  console.error('DATABASE_URL is not set and no --url was provided.');
  process.exit(1);
}

const requestedRounds =
  args.rounds === undefined ? null : Math.max(1, Number(args.rounds) || 20);
let rounds = requestedRounds ?? 20;
const coldAttempts = Math.max(1, Number(args.cold ?? 2) || 2);
const runExplain = !args['no-explain'];
const jsonMode = Boolean(args.json);
// Show per-scenario progress by default in human mode so slow remote links do
// not look stalled while the final tables are still being collected.
const showProgress = !jsonMode || Boolean(args.progress);

function log(...values: unknown[]) {
  if (jsonMode) console.error(...values);
  else console.log(...values);
}

function describeTarget(urlString: string) {
  try {
    const url = new URL(urlString);
    return {
      host: url.hostname,
      port: url.port || '5432',
      database: url.pathname.replace(/^\/+|\/+$/g, ''),
      display: `${url.hostname}:${url.port || '5432'}${url.pathname}`,
    };
  } catch {
    return { host: 'invalid', port: '', database: '', display: 'invalid URL' };
  }
}

const target = describeTarget(targetUrl);

// The app's `getDb()` reads process.env.DATABASE_URL lazily, so set it before
// dynamically importing the query modules below.
process.env.DATABASE_URL = targetUrl;

type Stats = {
  rounds: number;
  minMs: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  meanMs: number;
};

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

function summarize(samples: number[]): Stats {
  const sorted = [...samples].sort((a, b) => a - b);
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return {
    rounds: samples.length,
    minMs: round(sorted[0] ?? 0),
    p50Ms: round(percentile(sorted, 50)),
    p95Ms: round(percentile(sorted, 95)),
    maxMs: round(sorted[sorted.length - 1] ?? 0),
    meanMs: round(samples.reduce((sum, value) => sum + value, 0) / Math.max(1, samples.length)),
  };
}

async function timed<T>(fn: () => Promise<T>): Promise<[number, T]> {
  const start = performance.now();
  const result = await fn();
  return [performance.now() - start, result];
}

async function bench<T>(name: string, fn: () => Promise<T>): Promise<Stats> {
  for (let i = 0; i < Math.min(2, rounds); i += 1) {
    await fn();
  }
  const samples: number[] = [];
  for (let i = 0; i < rounds; i += 1) {
    const [elapsed] = await timed(fn);
    samples.push(elapsed);
  }
  return summarize(samples);
}

type ScenarioResult = { name: string; stats: Stats };
type ChainResult = { name: string; stats: Stats; queries?: number };
type ExplainResult = {
  name: string;
  executionMs: number;
  planningMs: number;
  totalCost: number;
  scans: string[];
  seqScansOn: string[];
};
type IndexInfo = {
  table_name: string;
  index_name: string;
  definition: string;
  columns: string[];
  indisprimary: boolean;
  indisunique: boolean;
};
type ExpectedIndex = {
  table: string;
  columns: string[];
  name: string;
  sql: string;
  reason: string;
};
type TableStat = {
  relname: string;
  liveRows: number;
  totalSize: string;
  seqScans: number;
  indexScans: number;
};

const EXPECTED_INDEXES: ExpectedIndex[] = [
  {
    table: 'session',
    columns: ['user_id'],
    name: 'session_user_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS session_user_id_idx ON "session" (user_id);',
    reason: 'Better Auth cascade/account cleanup lookups.',
  },
  {
    table: 'account',
    columns: ['user_id'],
    name: 'account_user_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS account_user_id_idx ON account (user_id);',
    reason: 'Linked-provider lookup and cascade deletes.',
  },
  {
    table: 'verification',
    columns: ['identifier'],
    name: 'verification_identifier_idx',
    sql: 'CREATE INDEX IF NOT EXISTS verification_identifier_idx ON verification (identifier);',
    reason: 'Better Auth verification lookup.',
  },
  {
    table: 'memberships',
    columns: ['student_id', 'start_date'],
    name: 'memberships_student_start_date_idx',
    sql: 'CREATE INDEX IF NOT EXISTS memberships_student_start_date_idx ON memberships (student_id, start_date);',
    reason: 'Latest-membership fallback and per-student sorted reads.',
  },
  {
    table: 'payments',
    columns: ['membership_id', 'due_date'],
    name: 'payments_membership_due_date_idx',
    sql: 'CREATE INDEX IF NOT EXISTS payments_membership_due_date_idx ON payments (membership_id, due_date);',
    reason: 'Payment join + ordering by due date.',
  },
  {
    table: 'workouts',
    columns: ['student_id', 'start_date'],
    name: 'workouts_student_start_date_idx',
    sql: 'CREATE INDEX IF NOT EXISTS workouts_student_start_date_idx ON workouts (student_id, start_date);',
    reason: 'Active/current workouts per student.',
  },
  {
    table: 'workout_items',
    columns: ['workout_id', 'position'],
    name: 'workout_items_workout_position_idx',
    sql: 'CREATE INDEX IF NOT EXISTS workout_items_workout_position_idx ON workout_items (workout_id, position);',
    reason: 'Items per workout ordered by position.',
  },
  {
    table: 'workout_items',
    columns: ['exercise_id'],
    name: 'workout_items_exercise_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS workout_items_exercise_id_idx ON workout_items (exercise_id);',
    reason: 'Restrict FK on exercise deletion.',
  },
  {
    table: 'workout_sessions',
    columns: ['student_id', 'started_at'],
    name: 'workout_sessions_student_started_idx',
    sql: 'CREATE INDEX IF NOT EXISTS workout_sessions_student_started_idx ON workout_sessions (student_id, started_at);',
    reason: 'Student history (newest first) per student.',
  },
  {
    table: 'workout_sessions',
    columns: ['workout_id'],
    name: 'workout_sessions_workout_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS workout_sessions_workout_id_idx ON workout_sessions (workout_id);',
    reason: 'Cascade delete / sessions by workout.',
  },
  {
    table: 'workout_session_sets',
    columns: ['session_id', 'set_number'],
    name: 'workout_session_sets_session_set_idx',
    sql: 'CREATE INDEX IF NOT EXISTS workout_session_sets_session_set_idx ON workout_session_sets (session_id, set_number);',
    reason: 'Sets for a session ordered by set number.',
  },
  {
    table: 'workout_session_sets',
    columns: ['exercise_id'],
    name: 'workout_session_sets_exercise_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS workout_session_sets_exercise_id_idx ON workout_session_sets (exercise_id);',
    reason: 'Exercise FK lookups and deletion checks.',
  },
  {
    table: 'workout_requests',
    columns: ['student_id', 'solved'],
    name: 'workout_requests_student_solved_idx',
    sql: 'CREATE INDEX IF NOT EXISTS workout_requests_student_solved_idx ON workout_requests (student_id, solved);',
    reason: 'Open-request duplicate check per student.',
  },
  {
    table: 'workout_requests',
    columns: ['created_at'],
    name: 'workout_requests_created_at_idx',
    sql: 'CREATE INDEX IF NOT EXISTS workout_requests_created_at_idx ON workout_requests (created_at);',
    reason: 'Professionals list latest requests first.',
  },
  {
    table: 'professional_students',
    columns: ['student_id', 'professional_id'],
    name: 'professional_students_student_idx',
    sql: 'CREATE INDEX IF NOT EXISTS professional_students_student_idx ON professional_students (student_id, professional_id);',
    reason: 'Reverse lookup for unassigned students / per-student checks.',
  },
  {
    table: 'exercise_muscles',
    columns: ['muscle_id'],
    name: 'exercise_muscles_muscle_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS exercise_muscles_muscle_id_idx ON exercise_muscles (muscle_id);',
    reason: 'Reverse FK lookup for muscle cascade/delete.',
  },
  {
    table: 'plan_features',
    columns: ['feature_id'],
    name: 'plan_features_feature_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS plan_features_feature_id_idx ON plan_features (feature_id);',
    reason: 'Feature deletion / assignments by feature.',
  },
  {
    table: 'class_schedules',
    columns: ['class_id'],
    name: 'class_schedules_class_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS class_schedules_class_id_idx ON class_schedules (class_id);',
    reason: 'Class FK lookups.',
  },
  {
    table: 'class_schedules',
    columns: ['professional_id'],
    name: 'class_schedules_professional_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS class_schedules_professional_id_idx ON class_schedules (professional_id);',
    reason: 'Professional FK lookups.',
  },
  {
    table: 'class_attendances',
    columns: ['schedule_id'],
    name: 'class_attendances_schedule_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS class_attendances_schedule_id_idx ON class_attendances (schedule_id);',
    reason: 'Schedule attendance lookups.',
  },
  {
    table: 'class_attendances',
    columns: ['student_id'],
    name: 'class_attendances_student_id_idx',
    sql: 'CREATE INDEX IF NOT EXISTS class_attendances_student_id_idx ON class_attendances (student_id);',
    reason: 'Student attendance lookups.',
  },
  {
    table: 'students',
    columns: ['status'],
    name: 'students_status_idx',
    sql: 'CREATE INDEX IF NOT EXISTS students_status_idx ON students (status);',
    reason: 'Admin dashboard status counts/unassigned students filter.',
  },
  {
    table: 'professionals',
    columns: ['approved'],
    name: 'professionals_approved_idx',
    sql: 'CREATE INDEX IF NOT EXISTS professionals_approved_idx ON professionals (approved);',
    reason: 'Pending approval list.',
  },
];

function printStatsTable(title: string, rows: { name: string; stats: Stats }[]) {
  log(`\n${title}`);
  const header = ['Scenario', 'Runs', 'min ms', 'p50 ms', 'p95 ms', 'max ms', 'mean ms'];
  const widths = [52, 5, 8, 8, 8, 8, 8];
  log(header.map((cell, i) => cell.padEnd(widths[i])).join(' '));
  log(widths.map((w) => '-'.repeat(w)).join(' '));
  for (const row of rows) {
    const { name, stats } = row;
    const values = [
      name.length > 51 ? `${name.slice(0, 48)}...` : name,
      String(stats.rounds),
      stats.minMs.toFixed(2),
      stats.p50Ms.toFixed(2),
      stats.p95Ms.toFixed(2),
      stats.maxMs.toFixed(2),
      stats.meanMs.toFixed(2),
    ];
    log(values.map((cell, i) => cell.padEnd(widths[i])).join(' '));
  }
}

function summarizePlan(plan: Record<string, unknown>, warnings: string[] = []): string[] {
  const nodes: string[] = [];
  const visit = (node: Record<string, unknown>) => {
    const type = String(node['Node Type'] ?? '');
    const relation = node['Relation Name'] ? String(node['Relation Name']) : null;
    const index = node['Index Name'] ? String(node['Index Name']) : null;
    const rows = typeof node['Actual Rows'] === 'number' ? Math.round(node['Actual Rows']) : null;
    if (type === 'Seq Scan' && relation) {
      const text = `Seq Scan on ${relation}`;
      nodes.push(rows !== null ? `${text} (${rows} rows)` : text);
      if (rows !== null && rows >= 2000) {
        warnings.push(`large sequential scan: ${relation} (${rows} rows)`);
      }
    } else if (type.includes('Index') && index) {
      nodes.push(`${type} ${index}`);
    } else if (['Nested Loop', 'Hash Join', 'Merge Join', 'Hash', 'Sort', 'Aggregate', 'GroupAggregate'].includes(type)) {
      // Keep only unusual/high-level nodes; scans are the interesting part.
      if (type.includes('Join') || type === 'Sort') nodes.push(type);
    }
    if (Array.isArray(node.Plans)) {
      for (const child of node.Plans as Record<string, unknown>[]) visit(child);
    }
  };
  visit(plan);
  // De-duplicate while preserving order so large plans stay readable.
  return [...new Set(nodes)];
}

type DiscoveryIds = {
  student_user_id: string | null;
  student_id: string | null;
  professional_user_id: string | null;
  professional_id: string | null;
  admin_user_id: string | null;
  workout_id: string | null;
};

async function main() {
  const raw = postgres(targetUrl, {
    max: 1,
    prepare: false,
    idle_timeout: 15,
    connect_timeout: 10,
    onnotice: () => {},
  });

  const report: Record<string, unknown> = {
    target,
    generatedAt: new Date().toISOString(),
    rounds,
  };

  try {
    log(`Gym ERP DB performance test`);
    log(`Target: ${target.display} (credentials hidden)`);
    log(`Rounds: ${rounds}`);

    // ---------------------------------------------------------------------
    // Server info
    // ---------------------------------------------------------------------
    const [serverInfo] = await raw`
      SELECT
        current_database() AS database,
        current_user AS db_user,
        version() AS version,
        current_setting('server_version_num')::int AS version_num,
        current_setting('shared_buffers') AS shared_buffers,
        current_setting('work_mem') AS work_mem
    `;
    report.server = {
      database: serverInfo.database,
      version: String(serverInfo.version).split(' on ')[0],
      sharedBuffers: serverInfo.shared_buffers,
      workMem: serverInfo.work_mem,
    };
    log(`Server: ${String(serverInfo.version).split(' on ')[0]} | database=${serverInfo.database} | shared_buffers=${serverInfo.shared_buffers} | work_mem=${serverInfo.work_mem}`);

    // ---------------------------------------------------------------------
    // Cold connect + first query
    // ---------------------------------------------------------------------
    const coldSamples: number[] = [];
    for (let i = 0; i < coldAttempts; i += 1) {
      const client = postgres(targetUrl, {
        max: 1,
        prepare: false,
        connect_timeout: 10,
        idle_timeout: 5,
        onnotice: () => {},
      });
      try {
        const started = performance.now();
        await client`SELECT 1 AS ok`;
        coldSamples.push(performance.now() - started);
      } finally {
        await client.end({ timeout: 5 });
      }
    }
    const coldStats = summarize(coldSamples);
    report.coldConnect = coldStats;
    log(`\nCold connect + first query: p50=${coldStats.p50Ms.toFixed(1)} ms | min=${coldStats.minMs.toFixed(1)} ms | max=${coldStats.maxMs.toFixed(1)} ms (${coldAttempts} fresh connection${coldAttempts === 1 ? '' : 's'})`);

    // ---------------------------------------------------------------------
    // Warm round-trip latency
    // ---------------------------------------------------------------------
    for (let i = 0; i < 3; i += 1) await raw`SELECT 1`;
    const warmSamples: number[] = [];
    const warmIterations = Math.max(rounds, 10);
    for (let i = 0; i < warmIterations; i += 1) {
      const started = performance.now();
      await raw`SELECT 1`;
      warmSamples.push(performance.now() - started);
    }
    const warmStats = summarize(warmSamples);
    report.warmRoundTrip = warmStats;
    log(`Warm SELECT 1 round-trip:     p50=${warmStats.p50Ms.toFixed(2)} ms | p95=${warmStats.p95Ms.toFixed(2)} ms | min=${warmStats.minMs.toFixed(2)} ms`);

    if (requestedRounds === null && warmStats.p50Ms > 50) {
      rounds = Math.min(rounds, 3);
      log(
        `Remote round-trip detected (p50 ${warmStats.p50Ms.toFixed(0)} ms): using ${rounds} rounds per scenario. Pass --rounds N to override.`,
      );
    }
    report.rounds = rounds;
    report.requestedRounds = requestedRounds;

    // ---------------------------------------------------------------------
    // Discover representative IDs (fall back safely if the DB is empty)
    // ---------------------------------------------------------------------
    const [idsRow] = await raw`
      SELECT
        (SELECT id FROM "user" WHERE role = 'student' ORDER BY created_at LIMIT 1) AS student_user_id,
        (SELECT id FROM students ORDER BY created_at LIMIT 1) AS student_id,
        (SELECT id FROM "user" WHERE role = 'professional' ORDER BY created_at LIMIT 1) AS professional_user_id,
        (SELECT id FROM professionals ORDER BY id LIMIT 1) AS professional_id,
        (SELECT id FROM "user" WHERE role = 'admin' ORDER BY created_at LIMIT 1) AS admin_user_id,
        (SELECT id FROM workouts ORDER BY id LIMIT 1) AS workout_id
    `;
    const ids = idsRow as DiscoveryIds;
    const zeroUuid = '00000000-0000-0000-0000-000000000000';
    const studentUserId = ids.student_user_id ?? 'no-such-user';
    const studentId = ids.student_id ?? zeroUuid;
    const professionalId = ids.professional_id ?? zeroUuid;
    const workoutId = ids.workout_id ?? zeroUuid;
    const adminUserId = ids.admin_user_id ?? studentUserId;

    const hasData = Boolean(ids.student_id || ids.workout_id);
    log(`Data present: ${hasData ? 'yes (using real sample IDs)' : 'empty/minimal database (using placeholder IDs; results are latency-only)'}`);

    // ---------------------------------------------------------------------
    // Table stats (used for warnings)
    // ---------------------------------------------------------------------
    const tableStatRows = await raw`
      SELECT
        c.relname,
        GREATEST(c.reltuples, 0)::bigint AS reltuples,
        s.n_live_tup AS n_live_tup,
        COALESCE(s.seq_scan, 0) AS seq_scan,
        COALESCE(s.idx_scan, 0) AS idx_scan,
        pg_size_pretty(pg_total_relation_size(c.oid)) AS total_size
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
      WHERE n.nspname = 'public' AND c.relkind = 'r'
      ORDER BY GREATEST(c.reltuples, 0) DESC, c.relname
    `;
    const tableStats: TableStat[] = tableStatRows.map((row) => ({
      relname: String(row.relname),
      liveRows: Number(row.n_live_tup ?? row.reltuples ?? 0),
      totalSize: String(row.total_size),
      seqScans: Number(row.seq_scan ?? 0),
      indexScans: Number(row.idx_scan ?? 0),
    }));
    const approxRowsByTable = new Map(tableStats.map((row) => [row.relname, row.liveRows]));

    // ---------------------------------------------------------------------
    // Real query-layer scenarios
    // ---------------------------------------------------------------------
    const studentsQueries = await import('../src/lib/queries/students');
    const userQueries = await import('../src/lib/queries/user');
    const paymentsQueries = await import('../src/lib/queries/payments');
    const plansQueries = await import('../src/lib/queries/plans');
    const workoutRequestsQueries = await import('../src/lib/queries/workout-requests');
    const professionalsQueries = await import('../src/lib/queries/professionals');
    const exercisesQueries = await import('../src/lib/queries/exercises');
    const membershipsQueries = await import('../src/lib/queries/memberships');
    const adminQueries = await import('../src/lib/queries/admin');

    const scenarios: { name: string; run: () => Promise<unknown> }[] = [
      {
        name: 'auth: session lookup by token',
        run: () =>
          raw`SELECT id, user_id, expires_at FROM "session" WHERE token = ${'perf-token-1'} LIMIT 1`,
      },
      { name: 'getUserData(userId)', run: () => userQueries.getUserData(adminUserId) },
      { name: 'getStudentData(userId)', run: () => studentsQueries.getStudentData(studentUserId) },
      {
        name: 'getStudentList()',
        run: () => studentsQueries.getStudentList(),
      },
      {
        name: 'getAssignedStudentList(professionalId)',
        run: () => studentsQueries.getAssignedStudentList(professionalId),
      },
      {
        name: 'getProfessionalProfile(userId)',
        run: () => professionalsQueries.getProfessionalProfile(ids.professional_user_id ?? 'no-such-user'),
      },
      {
        name: 'getCurrentWorkoutsWithItems(studentId)',
        run: () => studentsQueries.getCurrentWorkoutsWithItems(studentId),
      },
      {
        name: 'getWorkoutSessions(studentId)',
        run: () => studentsQueries.getWorkoutSessions(studentId),
      },
      {
        name: 'getPaymentsByUserId(userId)',
        run: () => paymentsQueries.getPaymentsByUserId(studentUserId),
      },
      {
        name: 'getMembershipPlanId(userId)',
        run: () => membershipsQueries.getMembershipPlanId(studentUserId),
      },
      {
        name: 'getMembershipUser(userId)',
        run: () => membershipsQueries.getMembershipUser(studentUserId),
      },
      {
        name: 'getPlansWithFeatures()',
        run: () => plansQueries.getPlansWithFeatures(),
      },
      {
        name: 'getAllExercises()',
        run: () => exercisesQueries.getAllExercises(),
      },
      {
        name: 'getExercisesWithMuscles()',
        run: () => exercisesQueries.getExercisesWithMuscles(),
      },
      {
        name: 'getWorkoutRequests()',
        run: () => workoutRequestsQueries.getWorkoutRequests(),
      },
      {
        name: 'getLinkedAccountProviders(userId)',
        run: () => userQueries.getLinkedAccountProviders(studentUserId),
      },
      {
        name: 'getAdminDashboardData()',
        run: () => adminQueries.getAdminDashboardData(),
      },
    ];

    const scenarioResults: ScenarioResult[] = [];
    for (const scenario of scenarios) {
      if (showProgress) log(`  running: ${scenario.name}`);
      let stats: Stats;
      try {
        stats = await bench(scenario.name, scenario.run);
      } catch (error) {
        log(`  ! ${scenario.name}: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      scenarioResults.push({ name: scenario.name, stats });
      if (showProgress) {
        log(`  done: ${scenario.name} — p50=${stats.p50Ms.toFixed(1)} ms (${stats.rounds} runs)`);
      }
    }
    report.scenarios = scenarioResults;
    printStatsTable('Query scenarios (real Drizzle query functions)', scenarioResults);

    // ---------------------------------------------------------------------
    // Page-chain simulations (round-trip amplification)
    // ---------------------------------------------------------------------
    const sessionLookup = () =>
      raw`SELECT id, user_id, expires_at FROM "session" WHERE token = ${'perf-token-1'} LIMIT 1`;

    const adminChain = async () => {
      // DashboardPage: session -> getUserData -> getAdminDashboardData (1 SQL).
      await sessionLookup();
      await userQueries.getUserData(adminUserId);
      await adminQueries.getAdminDashboardData();
    };

    const studentDashboardChain = async () => {
      // DashboardPage: session -> getUserData -> getStudentData ->
      // StudentDashboard Promise.all(current workouts, sessions).
      await sessionLookup();
      await userQueries.getUserData(adminUserId);
      await studentsQueries.getStudentData(studentUserId);
      await Promise.all([
        studentsQueries.getCurrentWorkoutsWithItems(studentId),
        studentsQueries.getWorkoutSessions(studentId),
      ]);
    };

    const plansPageChain = async () => {
      // PlansPage: Promise.all(catalog, session) -> membership plan lookup.
      await Promise.all([plansQueries.getPlansWithFeatures(), sessionLookup()]);
      await membershipsQueries.getMembershipPlanId(studentUserId);
    };

    const chainDefinitions = [
      { name: 'Admin dashboard page chain (3 stages)', run: adminChain, queries: 3 },
      { name: 'Student dashboard page chain (4 stages)', run: studentDashboardChain, queries: 4 },
      { name: 'Plans page chain (2 stages)', run: plansPageChain, queries: 2 },
    ];
    const chains: ChainResult[] = [];
    for (const definition of chainDefinitions) {
      if (showProgress) log(`  running: ${definition.name}`);
      const stats = await bench(definition.name, definition.run);
      chains.push({ name: definition.name, stats, queries: definition.queries });
      if (showProgress) {
        log(`  done: ${definition.name} — p50=${stats.p50Ms.toFixed(1)} ms (${stats.rounds} runs)`);
      }
    }
    report.pageChains = chains;
    printStatsTable('Page-chain simulations (round-trip amplification)', chains);
    log('Note: page chains use the current query functions and connection pool defaults. Fewer queries or a larger pool directly reduces these totals.');

    // ---------------------------------------------------------------------
    // Connection pool comparison: three SELECT 1 sequential vs concurrent
    // (Avoid launching concurrent queries on a max:1 pool: postgres.js may
    // pipeline them, which can stall against Supabase's transaction pooler.)
    // ---------------------------------------------------------------------
    async function measureSequential(poolMax: number) {
      const client = postgres(targetUrl, {
        max: poolMax,
        prepare: false,
        connect_timeout: 10,
        idle_timeout: 5,
        onnotice: () => {},
      });
      try {
        await client`SELECT 1`;
        const samples: number[] = [];
        const iterations = Math.min(Math.max(rounds, 5), 10);
        for (let i = 0; i < iterations; i += 1) {
          const started = performance.now();
          await client`SELECT 1`;
          await client`SELECT 1`;
          await client`SELECT 1`;
          samples.push(performance.now() - started);
        }
        return summarize(samples);
      } finally {
        await client.end({ timeout: 5 });
      }
    }
    async function measureParallel(poolMax: number) {
      const client = postgres(targetUrl, {
        max: poolMax,
        prepare: false,
        connect_timeout: 10,
        idle_timeout: 5,
        onnotice: () => {},
      });
      try {
        await client`SELECT 1`;
        const samples: number[] = [];
        const iterations = Math.min(Math.max(rounds, 5), 10);
        for (let i = 0; i < iterations; i += 1) {
          const started = performance.now();
          await Promise.all([client`SELECT 1`, client`SELECT 1`, client`SELECT 1`]);
          samples.push(performance.now() - started);
        }
        return summarize(samples);
      } finally {
        await client.end({ timeout: 5 });
      }
    }
    const sequential = await measureSequential(1);
    const pool3 = await measureParallel(3);
    report.poolComparison = { sequentialMax1: sequential, parallelMax3: pool3 };
    log(`\n3 sequential SELECT 1 (serialized like max:1) -> p50=${sequential.p50Ms.toFixed(2)} ms`);
    log(`3 concurrent SELECT 1 with max:3              -> p50=${pool3.p50Ms.toFixed(2)} ms`);

    // ---------------------------------------------------------------------
    // Index audit
    // ---------------------------------------------------------------------
    const indexRows = await raw`
      SELECT
        t.relname AS table_name,
        i.relname AS index_name,
        ix.indisprimary,
        ix.indisunique,
        pg_get_indexdef(ix.indexrelid) AS definition,
        COALESCE(
          array_remove(array_agg(a.attname ORDER BY k.ord), NULL),
          ARRAY[]::text[]
        ) AS columns
      FROM pg_class t
      JOIN pg_namespace n ON n.oid = t.relnamespace AND n.nspname = 'public'
      JOIN pg_index ix ON ix.indrelid = t.oid
      JOIN pg_class i ON i.oid = ix.indexrelid
      JOIN LATERAL unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord) ON true
      LEFT JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
      WHERE t.relkind = 'r'
      GROUP BY t.relname, i.relname, ix.indisprimary, ix.indisunique, ix.indexrelid
      ORDER BY t.relname, i.relname
    `;
    const existingIndexes: IndexInfo[] = indexRows.map((row) => ({
      table_name: String(row.table_name),
      index_name: String(row.index_name),
      definition: String(row.definition),
      columns: (row.columns as string[]) ?? [],
      indisprimary: Boolean(row.indisprimary),
      indisunique: Boolean(row.indisunique),
    }));
    const indexesByTable = new Map<string, IndexInfo[]>();
    for (const index of existingIndexes) {
      const list = indexesByTable.get(index.table_name) ?? [];
      list.push(index);
      indexesByTable.set(index.table_name, list);
    }

    const missing: ExpectedIndex[] = [];
    const covered: (ExpectedIndex & { by: string })[] = [];
    for (const expected of EXPECTED_INDEXES) {
      const candidates = indexesByTable.get(expected.table) ?? [];
      const match = candidates.find(
        (index) =>
          index.columns.length >= expected.columns.length &&
          expected.columns.every((column, i) => index.columns[i] === column),
      );
      if (match) covered.push({ ...expected, by: match.index_name });
      else missing.push(expected);
    }
    report.indexAudit = {
      existing: existingIndexes.map(({ table_name, index_name, columns, definition }) => ({
        table: table_name,
        name: index_name,
        columns,
        definition,
      })),
      missing,
      covered,
    };

    log(`\nIndex audit: ${existingIndexes.length} existing indexes across public tables`);
    log(`  covered recommendations: ${covered.length}/${EXPECTED_INDEXES.length}`);
    if (missing.length > 0) {
      log(`  missing/suggested indexes (${missing.length}):`);
      for (const expected of missing) {
        log(`    - ${expected.table}(${expected.columns.join(', ')}): ${expected.reason}`);
        log(`      ${expected.sql}`);
      }
    } else {
      log('  all expected indexes are present.');
    }

    // ---------------------------------------------------------------------
    // Table sizes / stats
    // ---------------------------------------------------------------------
    report.tables = tableStats;
    const nonEmptyTables = tableStats.filter((row) => row.liveRows > 0 || row.totalSize !== '0 bytes');
    log('\nTable statistics (approximate live rows, total size):');
    for (const row of nonEmptyTables.slice(0, 20)) {
      log(
        `  ${row.relname.padEnd(24)} rows≈${String(row.liveRows).padStart(8)}  size=${row.totalSize.padEnd(10)} seq=${row.seqScans} idx=${row.indexScans}`,
      );
    }

    // ---------------------------------------------------------------------
    // EXPLAIN ANALYZE
    // ---------------------------------------------------------------------
    if (runExplain) {
      const explainQueries: { name: string; query: string; params: string[] }[] = [
        {
          name: 'session lookup by token',
          query: 'SELECT id, user_id, expires_at FROM "session" WHERE token = $1 LIMIT 1',
          params: ['perf-token-1'],
        },
        {
          name: 'student by user_id',
          query: 'SELECT id FROM students WHERE user_id = $1 LIMIT 1',
          params: [studentUserId],
        },
        {
          name: 'current workouts for student',
          query:
            'SELECT * FROM workouts WHERE student_id = $1 AND start_date <= current_date AND (end_date IS NULL OR end_date >= current_date)',
          params: [studentId],
        },
        {
          name: 'workout items for workout',
          query:
            'SELECT wi.id, wi.workout_id, e.name FROM workout_items wi JOIN exercises e ON e.id = wi.exercise_id WHERE wi.workout_id = $1 ORDER BY wi.position',
          params: [workoutId],
        },
        {
          name: 'workout sessions with sets for student',
          query:
            'SELECT ws.id, w.title, ws.started_at, ws.completed_at, ws.status, e.name, wss.actual_reps, wss.actual_weight, wss.set_number FROM workout_sessions ws JOIN workouts w ON w.id = ws.workout_id LEFT JOIN workout_session_sets wss ON wss.session_id = ws.id LEFT JOIN exercises e ON e.id = wss.exercise_id WHERE ws.student_id = $1 ORDER BY ws.started_at ASC, wss.set_number ASC',
          params: [studentId],
        },
        {
          name: 'payments for user',
          query:
            'SELECT p.id, p.membership_id, p.amount, p.due_date, p.payment_date, p.status FROM payments p JOIN memberships m ON m.id = p.membership_id JOIN students s ON s.id = m.student_id WHERE s.user_id = $1 ORDER BY p.due_date',
          params: [studentUserId],
        },
        {
          name: 'live membership for student',
          query:
            "SELECT id FROM memberships WHERE student_id = $1 AND status IN ('pending', 'active') LIMIT 1",
          params: [studentId],
        },
        {
          name: 'assigned students for professional',
          query:
            'SELECT u.name, s.id FROM professional_students ps JOIN students s ON s.id = ps.student_id JOIN "user" u ON u.id = s.user_id WHERE ps.professional_id = $1',
          params: [professionalId],
        },
        {
          name: 'open workout request for student',
          query:
            'SELECT id FROM workout_requests WHERE student_id = $1 AND (solved = false OR solved IS NULL) LIMIT 1',
          params: [studentId],
        },
        {
          name: 'unassigned active students (admin)',
          query:
            "SELECT s.id, u.name FROM students s JOIN \"user\" u ON u.id = s.user_id LEFT JOIN professional_students ps ON ps.student_id = s.id WHERE s.status = 'active' AND ps.student_id IS NULL ORDER BY u.name",
          params: [],
        },
        {
          name: 'pending professionals (admin)',
          query:
            "SELECT p.id, u.name FROM professionals p JOIN \"user\" u ON u.id = p.user_id WHERE p.approved = false AND u.role = 'professional' ORDER BY u.created_at DESC",
          params: [],
        },
      ];

      const explainResults: ExplainResult[] = [];
      log('\nEXPLAIN ANALYZE plans:');
      for (const item of explainQueries) {
        try {
          const rows = await raw.unsafe(
            `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${item.query}`,
            item.params,
          );
          const rawPlan = rows[0]?.['QUERY PLAN'];
          const parsed = (typeof rawPlan === 'string' ? JSON.parse(rawPlan) : rawPlan) as Array<{
            Plan: Record<string, unknown>;
            'Planning Time': number;
            'Execution Time': number;
          }>;
          const entry = parsed[0];
          const warnings: string[] = [];
          const scans = summarizePlan(entry.Plan, warnings);
          for (const warning of warnings) {
            // Use approximate table size for context.
            const match = /large sequential scan: (\S+)/.exec(warning);
            const tableRowCount = match ? approxRowsByTable.get(match[1]) : undefined;
            const suffix = tableRowCount ? ` (~${tableRowCount} live rows)` : '';
            log(`  ! ${item.name}: ${warning}${suffix}`);
          }
          const result: ExplainResult = {
            name: item.name,
            executionMs: Math.round(entry['Execution Time'] * 1000) / 1000,
            planningMs: Math.round(entry['Planning Time'] * 1000) / 1000,
            totalCost: Math.round(Number(entry.Plan['Total Cost'] ?? 0) * 100) / 100,
            scans,
            seqScansOn: scans
              .filter((scan) => scan.startsWith('Seq Scan on '))
              .map((scan) => scan.slice('Seq Scan on '.length).split(' (')[0]),
          };
          explainResults.push(result);
          log(
            `  ${item.name.padEnd(42)} exec=${result.executionMs.toFixed(2)}ms plan=${result.planningMs.toFixed(2)}ms cost=${result.totalCost} | ${scans.slice(0, 4).join('; ') || 'no scans'}`,
          );
        } catch (error) {
          log(`  ! ${item.name}: EXPLAIN failed: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      report.explain = explainResults;
    }

    // ---------------------------------------------------------------------
    // Pool/connection advice
    // ---------------------------------------------------------------------
    const tips: string[] = [];
    if (target.host.endsWith('pooler.supabase.com') && target.port === '6543') {
      tips.push('You are using the Supabase transaction pooler (port 6543): keep prepare:false and a small pool on serverless.');
    }
    if (target.host.endsWith('pooler.supabase.com') && warmStats.p50Ms > 30) {
      tips.push(`Warm query RTT is ${warmStats.p50Ms.toFixed(0)} ms per query. Every sequential query costs a full RTT: co-locate the app/functions with the database region and consolidate queries.`);
    }
    if (coldStats.p50Ms > 500) {
      tips.push(`Cold connect takes ${coldStats.p50Ms.toFixed(0)} ms. Keep functions warm/reused where possible and avoid opening a fresh connection per request.`);
    }
    if (missing.length > 0) {
      tips.push(`${missing.length} recommended index(es) are missing; apply the generated DDL on a disposable/dev database first and verify with EXPLAIN.`);
    }
    if (tips.length > 0) {
      log('\nNotes:');
      for (const tip of tips) log(`  - ${tip}`);
    }
    report.notes = tips;

    if (jsonMode) {
      console.log(JSON.stringify(report, null, 2));
    }
  } finally {
    await raw.end({ timeout: 5 });
    // Close the app's cached Drizzle client so the process can exit promptly.
    const appClient = (
      globalThis as { db?: { $client?: postgres.Sql } }
    ).db?.$client;
    if (appClient) await appClient.end({ timeout: 5 });
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Performance test failed: ${message}`);
  process.exit(1);
});
