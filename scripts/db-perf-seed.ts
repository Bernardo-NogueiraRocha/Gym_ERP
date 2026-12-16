/**
 * Prepares a disposable local database with synthetic data for `npm run db:perf`.
 *
 * Defaults to `postgresql://postgres:postgrespassword@localhost:5432/gym_erp_perf`
 * (or PERF_DATABASE_URL). It creates the database if missing, pushes the Drizzle
 * schema, truncates every public table and inserts a deterministic synthetic
 * dataset sized to expose missing indexes and slow query shapes.
 *
 * Safety: refuses non-local hosts and databases whose name does not look
 * disposable, unless the caller passes both `--allow-non-local` and a database
 * name containing "perf". Never point this at production.
 */
import { spawnSync } from 'node:child_process';
import postgres from 'postgres';
import dotenv from 'dotenv';

import {
  exerciseData,
  featureData,
  muscleData,
  planData,
  planFeatureRules,
} from '../src/db/reference-data';

dotenv.config({ path: '.env.local' });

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
const targetUrl =
  (typeof args.url === 'string' && args.url) ||
  process.env.PERF_DATABASE_URL ||
  'postgresql://postgres:postgrespassword@localhost:5432/gym_erp_perf';

const studentCount = Math.max(10, Number(args.students ?? 500) || 500);
const sessionsPerStudent = Math.max(1, Number(args.sessions ?? 20) || 20);
const setsPerSession = Math.max(1, Number(args.sets ?? 10) || 10);

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'postgres']);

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

  if (!LOCAL_HOSTS.has(host)) {
    if (!args['allow-non-local'] || !/perf/i.test(dbName)) {
      console.error(
        `Refusing to modify non-local database ${host}/${dbName}. This script truncates tables. Use a local disposable database, or pass --allow-non-local with a database name containing "perf".`,
      );
      process.exit(1);
    }
  }

  return { url, host, dbName };
}

async function ensureDatabase(url: URL, dbName: string) {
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
      await admin.unsafe(`CREATE DATABASE "${dbName}"`);
      console.log(`Created database "${dbName}".`);
    }
  } finally {
    await admin.end({ timeout: 5 });
  }
}

function pushSchema(url: string) {
  console.log('Applying Drizzle schema…');
  const result = spawnSync('npx', ['drizzle-kit', 'push', '--force'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
  if (result.status !== 0) {
    throw new Error('drizzle-kit push failed.');
  }
}

async function truncateAll(sql: postgres.Sql) {
  const tables = await sql`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename NOT LIKE '\\_%'
  `;
  if (tables.length === 0) return;
  const list = tables.map((row) => `"${row.tablename}"`).join(', ');
  await sql.unsafe(`TRUNCATE ${list} CASCADE`);
}

async function seed(sql: postgres.Sql) {
  console.log('Seeding reference catalog…');
  const muscles = await sql`
    INSERT INTO muscles ${sql(
      muscleData.map((muscle) => ({
        name: muscle.name,
        slug: muscle.slug,
        body_group: muscle.bodyGroup,
      })),
      'name',
      'slug',
      'body_group',
    )}
    RETURNING id, slug
  `;
  const muscleBySlug = new Map(muscles.map((row) => [row.slug as string, row.id as string]));

  const exercises = await sql`
    INSERT INTO exercises ${sql(
      exerciseData.map((exercise) => ({ name: exercise.name })),
      'name',
    )}
    RETURNING id, name
  `;
  const exerciseByName = new Map(exercises.map((row) => [row.name as string, row.id as string]));

  await sql`
    INSERT INTO exercise_muscles ${sql(
      exerciseData.flatMap((exercise) =>
        exercise.muscles.map((muscle) => ({
          exercise_id: exerciseByName.get(exercise.name),
          muscle_id: muscleBySlug.get(muscle.slug),
          stimulus_strength: muscle.stimulusStrength,
        })),
      ),
      'exercise_id',
      'muscle_id',
      'stimulus_strength',
    )}
  `;

  const plans = await sql`
    INSERT INTO plans ${sql(
      planData.map((plan) => ({
        name: plan.name,
        billing_cycle: plan.billingCycle,
        base_price: plan.basePrice,
      })),
      'name',
      'billing_cycle',
      'base_price',
    )}
    RETURNING id, billing_cycle
  `;
  const planByCycle = new Map(
    plans.map((row) => [row.billing_cycle as string, row.id as string]),
  );

  const features = await sql`
    INSERT INTO features ${sql(
      featureData.map((feature) => ({
        name: feature.name,
        description: feature.description,
      })),
      'name',
      'description',
    )}
    RETURNING id, name
  `;
  const featureByName = new Map(features.map((row) => [row.name as string, row.id as string]));

  const planFeatureRows = planFeatureRules.flatMap((rule) => {
    const planId = planByCycle.get(rule.planCycle);
    const featureId = featureByName.get(rule.featureName);
    return planId && featureId ? [{ plan_id: planId, feature_id: featureId, included: rule.included }] : [];
  });
  if (planFeatureRows.length > 0) {
    await sql`
      INSERT INTO plan_features ${sql(
        planFeatureRows,
        'plan_id',
        'feature_id',
        'included',
      )}
    `;
  }

  const professionalCount = Math.max(5, Math.round(studentCount / 20));

  console.log(
    `Seeding synthetic data: ${studentCount} students, ${professionalCount} professionals, ` +
      `${studentCount * 10} workouts, ${studentCount * sessionsPerStudent} sessions, ` +
      `${studentCount * sessionsPerStudent * setsPerSession} sets…`,
  );

  await sql.unsafe(
    `
    INSERT INTO "user" (id, name, email, email_verified, role, created_at, updated_at)
    SELECT
      'perf_student_' || i,
      'Perf Student ' || i,
      'perf.student.' || i || '@example.test',
      true,
      'student'::user_role,
      now() - ((i % 365) * interval '1 day'),
      now()
    FROM generate_series(1, $1::int) i
    `,
    [studentCount],
  );

  await sql.unsafe(
    `
    INSERT INTO "user" (id, name, email, email_verified, role, created_at, updated_at)
    SELECT
      'perf_prof_' || i,
      'Perf Professional ' || i,
      'perf.prof.' || i || '@example.test',
      true,
      'professional'::user_role,
      now() - ((i % 365) * interval '1 day'),
      now()
    FROM generate_series(1, $1::int) i
    `,
    [professionalCount],
  );

  await sql.unsafe(
    `
    INSERT INTO professionals (user_id, cref, specialty, approved)
    SELECT
      'perf_prof_' || i,
      'CREF-' || lpad(i::text, 6, '0'),
      'Strength',
      i <= $1::int - 2
    FROM generate_series(1, $1::int) i
    `,
    [professionalCount],
  );

  await sql.unsafe(
    `
    INSERT INTO students (user_id, cpf, phone, status)
    SELECT
      'perf_student_' || i,
      lpad(i::text, 11, '0'),
      NULL,
      CASE WHEN i % 25 = 0 THEN 'suspended'::status
           WHEN i % 50 = 0 THEN 'cancelled'::status
           ELSE 'active'::status END
    FROM generate_series(1, $1::int) i
    `,
    [studentCount],
  );

  await sql.unsafe(
    `
    WITH p AS (
      SELECT id, row_number() OVER (ORDER BY id) rn, count(*) OVER () cnt FROM professionals
    ), s AS (
      SELECT id, row_number() OVER (ORDER BY id) rn FROM students
    )
    INSERT INTO professional_students (professional_id, student_id)
    SELECT p.id, s.id
    FROM s
    JOIN p ON p.rn = 1 + ((s.rn - 1) % p.cnt)
    `,
  );

  await sql.unsafe(
    `
    INSERT INTO session (id, expires_at, token, created_at, updated_at, user_id)
    SELECT
      'perf_session_' || i,
      now() + interval '7 days',
      'perf-token-' || i,
      now(),
      now(),
      'perf_student_' || i
    FROM generate_series(1, $1::int) i
    `,
    [studentCount],
  );

  await sql.unsafe(
    `
    INSERT INTO workouts (student_id, prescribed_by_professional_id, title, start_date, end_date)
    SELECT
      s.id,
      p.id,
      'Perf Workout ' || gs.n,
      current_date - (gs.n * 7),
      CASE WHEN gs.n <= 3 THEN NULL ELSE current_date - ((gs.n - 3) * 7) END
    FROM students s
    CROSS JOIN generate_series(1, 10) gs(n)
    CROSS JOIN LATERAL (SELECT id FROM professionals ORDER BY id LIMIT 1) p
    `,
  );

  await sql.unsafe(
    `
    WITH ex AS (
      SELECT id, row_number() OVER (ORDER BY id) rn, count(*) OVER () cnt FROM exercises
    ), wk AS (
      SELECT id, row_number() OVER (ORDER BY id) rn FROM workouts
    )
    INSERT INTO workout_items (workout_id, exercise_id, position, sets, reps, rest_seconds)
    SELECT
      wk.id,
      ex.id,
      gs.n - 1,
      3 + (gs.n % 3),
      8 + (gs.n % 4),
      30 + ((gs.n % 4) * 15)
    FROM wk
    CROSS JOIN generate_series(1, 8) gs(n)
    JOIN ex ON ex.rn = 1 + ((wk.rn + gs.n) % ex.cnt)
    `,
  );

  await sql.unsafe(
    `
    WITH w AS (
      SELECT id, student_id, row_number() OVER (PARTITION BY student_id ORDER BY id) rn
      FROM workouts
    ), s AS (
      SELECT id, row_number() OVER (ORDER BY id) rn FROM students
    )
    INSERT INTO workout_sessions (student_id, workout_id, status, started_at, completed_at)
    SELECT
      s.id,
      w.id,
      'completed'::session_status,
      now() - (gs.n * 2) * interval '1 day' - ((s.rn % 12) * interval '1 hour'),
      now() - (gs.n * 2) * interval '1 day' - ((s.rn % 12) * interval '1 hour') + interval '1 hour'
    FROM s
    CROSS JOIN generate_series(1, $1::int) gs(n)
    JOIN w ON w.student_id = s.id AND w.rn = 1 + ((gs.n - 1) % 10)
    `,
    [sessionsPerStudent],
  );

  await sql.unsafe(
    `
    WITH ex AS (
      SELECT id, row_number() OVER (ORDER BY id) rn, count(*) OVER () cnt FROM exercises
    ), ss AS (
      SELECT id, row_number() OVER (ORDER BY id) rn FROM workout_sessions
    )
    INSERT INTO workout_session_sets
      (session_id, exercise_id, set_number, target_reps, actual_reps, actual_weight, completed)
    SELECT
      ss.id,
      ex.id,
      gs.n,
      10,
      6 + (gs.n % 5),
      20 + (ss.rn % 80) + gs.n,
      true
    FROM ss
    CROSS JOIN generate_series(1, $1::int) gs(n)
    JOIN ex ON ex.rn = 1 + ((ss.rn + gs.n) % ex.cnt)
    `,
    [setsPerSession],
  );

  await sql.unsafe(
    `
    WITH pl AS (
      SELECT id, row_number() OVER (ORDER BY id) rn, count(*) OVER () cnt FROM plans
    ), st AS (
      SELECT id, row_number() OVER (ORDER BY id) rn FROM students
    )
    INSERT INTO memberships
      (student_id, plan_id, start_date, end_date, applied_discount, status)
    SELECT
      st.id,
      pl.id,
      current_date - 30,
      current_date + 150,
      0,
      'active'::membership_status
    FROM st
    JOIN pl ON pl.rn = 1 + ((st.rn - 1) % pl.cnt)
    `,
  );

  await sql.unsafe(
    `
    WITH pl AS (
      SELECT id, row_number() OVER (ORDER BY id) rn, count(*) OVER () cnt FROM plans
    ), st_all AS (
      SELECT id, row_number() OVER (ORDER BY id) rn FROM students
    ), st AS (
      SELECT id, rn FROM st_all WHERE rn % 2 = 0
    )
    INSERT INTO memberships
      (student_id, plan_id, start_date, end_date, applied_discount, status)
    SELECT
      st.id,
      pl.id,
      current_date - 400,
      current_date - 220,
      0,
      'canceled'::membership_status
    FROM st
    JOIN pl ON pl.rn = 1 + ((st.rn - 1) % pl.cnt)
    `,
  );

  await sql.unsafe(
    `
    WITH m AS (
      SELECT id, start_date, status, row_number() OVER (ORDER BY id) rn FROM memberships
    )
    INSERT INTO payments (membership_id, amount, due_date, payment_date, status)
    SELECT
      m.id,
      99.90 + ((m.rn % 4) * 50),
      m.start_date + (gs.n * 30),
      CASE WHEN m.status = 'canceled'::membership_status OR gs.n <= 1
           THEN m.start_date + (gs.n * 30) ELSE NULL END,
      CASE WHEN m.status = 'canceled'::membership_status OR gs.n <= 1
           THEN 'completed'::payment_status ELSE 'pending'::payment_status END
    FROM m
    CROSS JOIN generate_series(0, 3) gs(n)
    `,
  );

  await sql.unsafe(
    `
    WITH s AS (
      SELECT id, row_number() OVER (ORDER BY id) rn FROM students
    )
    INSERT INTO workout_requests
      (student_id, experience_level, priorities, focused_muscles, has_injuries, solved, created_at)
    SELECT
      s.id,
      CASE WHEN s.rn % 3 = 0 THEN 'beginner'::experience_level
           WHEN s.rn % 3 = 1 THEN 'intermediate'::experience_level
           ELSE 'advanced'::experience_level END,
      'Hypertrophy',
      'Chest',
      false,
      (s.rn % 4 = 0),
      now() - ((s.rn % 100) * interval '1 day')
    FROM s
    WHERE s.rn % 2 = 0
    `,
  );

  await sql.unsafe('ANALYZE');
}

async function main() {
  const { url } = validateTarget(targetUrl);
  const dbName = url.pathname.replace(/^\/+|\/+$/g, '');
  const redacted = `${url.hostname}:${url.port || '5432'}/${dbName}`;

  await ensureDatabase(url, dbName);
  pushSchema(url.toString());

  const sql = postgres(url.toString(), {
    max: 1,
    prepare: false,
    connect_timeout: 10,
    idle_timeout: 5,
    onnotice: () => {},
  });

  try {
    await truncateAll(sql);
    await seed(sql);

    const counts = await sql`
      SELECT
        (SELECT count(*) FROM students)::int AS students,
        (SELECT count(*) FROM professionals)::int AS professionals,
        (SELECT count(*) FROM workouts)::int AS workouts,
        (SELECT count(*) FROM workout_items)::int AS workout_items,
        (SELECT count(*) FROM workout_sessions)::int AS workout_sessions,
        (SELECT count(*) FROM workout_session_sets)::int AS workout_session_sets,
        (SELECT count(*) FROM memberships)::int AS memberships,
        (SELECT count(*) FROM payments)::int AS payments,
        (SELECT count(*) FROM workout_requests)::int AS workout_requests
    `;
    const [row] = counts;
    console.log(`\nSynthetic database ready at ${redacted}`);
    console.log(JSON.stringify(row, null, 2));
    console.log('\nRun the benchmark with: npm run db:perf -- --url <this database URL>');
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error('Failed to prepare synthetic performance database:', error instanceof Error ? error.message : error);
  process.exit(1);
});
