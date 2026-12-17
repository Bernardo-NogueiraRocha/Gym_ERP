# Database Performance

This document covers the database performance benchmark, the optimizations
currently implemented, and the highest-impact tuning steps for local
development, Vercel (Hobby/free), and Supabase (free tier).

## Status

- **Implemented:** read-only benchmark (`npm run db:perf`), disposable synthetic
  dataset setup (`npm run db:perf:setup`) and cleanup (`npm run db:perf:clear`),
  schema indexes, consolidated page
  queries, bounded workout history, configurable pool/prepared statements, and
  Vercel function region alignment (`vercel.json`).
- **Proposed / optional:** Next.js data-cache caching for the shared plan /
  exercise catalog, further pagination of admin lists, and a Supabase project
  migration to a closer region if most users are in Brazil.

## Running the benchmark

```bash
# 1. Create/refresh a disposable local database with ~100k synthetic sets.
npm run db:perf:setup

# 2. Benchmark the app's real Drizzle query functions and query plans.
npm run db:perf -- --url postgresql://postgres:postgrespassword@localhost:5432/gym_erp_perf

# 3. Benchmark an existing database (uses DATABASE_URL; read-only, no writes).
npm run db:perf -- --rounds 5 --no-explain

# 4. Drop the disposable performance database when you are done.
npm run db:perf:clear

# Options: --url <url> --rounds 20 --cold 2 --no-explain --json --help
```

`db:perf:clear` drops the disposable database (default target matches
`db:perf:setup`: `PERF_DATABASE_URL` or the local `gym_erp_perf` URL). It only
drops databases whose name contains `perf` and refuses non-local hosts unless
`--allow-non-local` is passed. Use `--url <url>` to target another disposable
performance database.

The default target for `db:perf` is `DATABASE_URL` (the `--url` flag overrides
it). `db:perf:setup` defaults to
`postgresql://postgres:postgrespassword@localhost:5432/gym_erp_perf` (or
`PERF_DATABASE_URL`). It refuses non-local hosts and non-disposable database
names by default, and it truncates tables, so never point it at production.

The script is read-only: it runs only `SELECT` and `EXPLAIN ANALYZE` on
`SELECT` statements. Credentials are redacted from all output.

### What it reports

1. **Cold connection + first query** (TCP/TLS/auth overhead).
2. **Warm round-trip latency** (`SELECT 1`) — the cost of one sequential query
   when the database is remote.
3. **Real query-layer scenarios** using the same Drizzle functions the pages
   call, with p50/p95/min/max.
4. **Page-chain simulations** showing round-trip amplification (sequential
   awaits, `Promise.all` behavior with the configured pool).
5. **Pool comparison** — three sequential `SELECT 1` vs three concurrent
   `SELECT 1` with `max:3`.
6. **Index coverage audit** — lists missing indexes and prints ready-to-run
   `CREATE INDEX` DDL.
7. **Table sizes / row estimates** and **EXPLAIN ANALYZE** plans, flagging
   sequential scans on large tables.

## What was slow

Profiling the project with the benchmark showed that the free-tier limits were
not the primary bottleneck for the current workload:

1. **Network round-trip dominated.** The remote Supabase transaction pooler in
   `us-west-2` measured roughly **256–277 ms per warm `SELECT 1`** and
   **~1.3–1.8 s for a cold connection + first query** from a development machine
   in Brazil. A dashboard page that issued 7 sequential queries spent ~2 s just
   waiting on the network, regardless of how fast Postgres was. The real query
   functions measured ~225–650 ms per call against Supabase depending on
   server-side work and pooler jitter.
2. **Missing indexes.** Only primary keys/unique constraints and the partial
   memberships index existed. Foreign keys and filter/sort columns
   (`workouts.student_id`, `workout_items.workout_id`,
   `workout_session_sets.session_id`, `payments.membership_id`,
   `workout_sessions.student_id`, `professional_students.student_id`, etc.) had
   no indexes, producing sequential scans that grew with data volume.
3. **Sequential query amplification in pages.** `getCurrentWorkoutsWithItems`
   issued 3 dependent queries; the admin dashboard issued 7 sequential queries;
   the student dashboard fetched the student profile twice and its history query
   was unbounded; membership queries fetched the student and then the
   membership in two round-trips.
4. **Pool serialization / pipelining.** `max: 1` makes `Promise.all()` queries
   run one after another (or pipelined together); against Supabase's
   transaction pooler, overlapping queries on a single connection stalled in
   testing. A tiny pool (at least 2) avoids that and lets concurrent branches
   overlap their RTTs.

## Results on the disposable synthetic dataset

Synthetic scale: 500 students, 5,000 workouts, 40,000 workout items, 10,000
sessions, 100,000 session sets, 3,000 payments. Local Docker Postgres 16; p50
latency in milliseconds:

| Scenario | Before | After |
| --- | ---: | ---: |
| `getCurrentWorkoutsWithItems` | 5.90 | 1.66 |
| `getWorkoutSessions` | 7.28 | 2.16 |
| Student dashboard page chain | 15.17 | 3.92 |
| Plans page chain | 1.97 | 1.37 |
| Admin dashboard page chain | 7 sequential queries (~2.6 ms locally) | 3 stages, 1 combined SQL query |
| Missing recommended indexes | 23 | 0 |

The "before" numbers used the original query code and `max: 1` pool. The local
absolute numbers are small because localhost RTT is ~0.2 ms; on a remote
Supabase connection every remaining stage costs ~256–277 ms (plus server time),
and the measured post-change page chains were ~1.5 s (admin), ~2.3 s (student),
and ~0.9 s (plans) in a single cold-cache sampling on the remote free-tier
project. Reducing the admin chain from 7 sequential round-trips to 3 and the
student chain from 7 to 4 is therefore the dominant win on Vercel/remote setups.

> Note: the original `max: 1` configuration could stall when `Promise.all()`
> overlapped queries through the Supabase transaction pooler (`postgres.js`
> pipelines queued queries on one connection). A pool of at least 2 prevents
> this; the client now defaults to 2 on Vercel.

EXPLAIN improved accordingly: the sessions-with-sets query dropped from a
sequential scan over 100,000 rows (~10.9 ms) to index scans (~1.3 ms), current
workouts moved from a sequential scan to `workouts_student_start_date_idx`, and
payments moved to `payments_membership_due_date_idx`.

## How to squeeze the most performance

### 1. Use local Postgres for local development (biggest local win)

`.env.local` should point `DATABASE_URL` at the local Docker database, not
Supabase. The repository already provides it:

```bash
docker compose up -d postgres
# DATABASE_URL=postgresql://postgres:postgrespassword@localhost:5432/gym_erp
npm run db:push
npm run db:init   # or destructive `db:seed` on this disposable local DB only
```

This turns ~277 ms per query into ~0.2 ms, which also makes Next.js dev
feedback and integration tests fast. Use Supabase for deployed environments.

### 2. Co-locate Vercel functions with Supabase

`vercel.json` now sets the function region to `pdx1` (US West, Portland) because
the configured Supabase project is in `us-west-2` (Oregon). On Vercel Hobby,
confirm that this region matches the Supabase project in the Vercel dashboard.

If most of your users are in Brazil, the best long-term setup is:

1. Create/migrate the Supabase project to **South America (`sa-east-1`, São
   Paulo)** (free-tier projects can be recreated and restored with `pg_dump` /
   `psql`, or contact Supabase support; verify backups before migrating).
2. Change `vercel.json` to `"regions": ["gru1"]` (São Paulo).
3. Update `DATABASE_URL` in Vercel to the new pooler host (port `6543`).

Keep the app and database in the same region; an intercontinental hop costs
~150–300 ms on every query and cannot be fixed with indexes.

### 3. Apply the new indexes to the live database

The Drizzle schema now declares the recommended indexes, so a reviewed
`npm run db:push` applies them to a target database. Do not run it blindly on
an unknown/production database. To apply only the indexes to an existing
Supabase database, run these one at a time (on a live database prefer
`CREATE INDEX CONCURRENTLY`, outside a transaction):

```sql
CREATE INDEX IF NOT EXISTS session_user_id_idx ON "session" (user_id);
CREATE INDEX IF NOT EXISTS account_user_id_idx ON account (user_id);
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON verification (identifier);
CREATE INDEX IF NOT EXISTS memberships_student_start_date_idx ON memberships (student_id, start_date);
CREATE INDEX IF NOT EXISTS payments_membership_due_date_idx ON payments (membership_id, due_date);
CREATE INDEX IF NOT EXISTS workouts_student_start_date_idx ON workouts (student_id, start_date);
CREATE INDEX IF NOT EXISTS workout_items_workout_position_idx ON workout_items (workout_id, position);
CREATE INDEX IF NOT EXISTS workout_items_exercise_id_idx ON workout_items (exercise_id);
CREATE INDEX IF NOT EXISTS workout_sessions_student_started_idx ON workout_sessions (student_id, started_at);
CREATE INDEX IF NOT EXISTS workout_sessions_workout_id_idx ON workout_sessions (workout_id);
CREATE INDEX IF NOT EXISTS workout_session_sets_session_set_idx ON workout_session_sets (session_id, set_number);
CREATE INDEX IF NOT EXISTS workout_session_sets_exercise_id_idx ON workout_session_sets (exercise_id);
CREATE INDEX IF NOT EXISTS workout_requests_student_solved_idx ON workout_requests (student_id, solved);
CREATE INDEX IF NOT EXISTS workout_requests_created_at_idx ON workout_requests (created_at);
CREATE INDEX IF NOT EXISTS professional_students_student_idx ON professional_students (student_id, professional_id);
CREATE INDEX IF NOT EXISTS exercise_muscles_muscle_id_idx ON exercise_muscles (muscle_id);
CREATE INDEX IF NOT EXISTS plan_features_feature_id_idx ON plan_features (feature_id);
CREATE INDEX IF NOT EXISTS class_schedules_class_id_idx ON class_schedules (class_id);
CREATE INDEX IF NOT EXISTS class_schedules_professional_id_idx ON class_schedules (professional_id);
CREATE INDEX IF NOT EXISTS class_attendances_schedule_id_idx ON class_attendances (schedule_id);
CREATE INDEX IF NOT EXISTS class_attendances_student_id_idx ON class_attendances (student_id);
CREATE INDEX IF NOT EXISTS students_status_idx ON students (status);
CREATE INDEX IF NOT EXISTS professionals_approved_idx ON professionals (approved);
```

After applying, run `npm run db:perf -- --rounds 5` against that database and
confirm the index audit reports `all expected indexes are present` and that
large sequential scans disappear from the EXPLAIN section.

### 4. Database connection settings

Implemented in `src/db/index.ts`:

- **`prepare`** is automatic: `false` on the Supabase transaction pooler (port
  `6543`), `true` for local Postgres or direct/session connections (port
  `5432`). Override with `DB_PREPARE=true|false` if you use a different pooler.
- **Pool size**: defaults to **2 on Vercel** (small enough for many serverless
  instances not to exhaust the free-tier pooler, but enough to avoid queued
  concurrent queries on one connection) and **4 on local/long-lived servers**.
  Override with `DB_POOL_MAX` (capped at 20):
  - **Do not set `DB_POOL_MAX=1` against the transaction pooler.** With
    `max: 1`, `postgres.js` can pipeline overlapping queries (`Promise.all` or
    concurrent requests on the same instance) on one connection, which stalled
    against Supabase's transaction pooler in testing. Keep at least `2`.
  - Locally connected to remote Supabase, `DB_POOL_MAX=4` lets independent
    `Promise.all` branches overlap their RTTs.
  - On Vercel Fluid Compute with moderate traffic, raising `DB_POOL_MAX` can
    help concurrency, but watch Supabase connection errors before raising it.
- Keep using the **transaction pooler on port `6543`** in Vercel; do not use
  the direct port `5432` connection string on serverless. If `postgres.js`
  still reports timeouts/pipelining stalls during cold starts, try the
  session-mode pooler on port `5432` with `DB_POOL_MAX=2` (free-tier session
  mode has a small project-wide client cap, so do not raise it).
- **`fetch_types: false`** skips postgres.js's per-connection type
  introspection query. The schema uses only built-in Postgres types, so this
  saves a cold-start round-trip.
- `idle_timeout: 20` closes idle connections; `connect_timeout: 10` fails fast.

### 5. Query and application optimizations (implemented)

- `getCurrentWorkoutsWithItems` now fetches workouts, items, exercises and
  muscles in **one** query.
- `getWorkoutSessions` bounds history to the latest **100** sessions (the
  dashboard shows recent history; add pagination if full history is needed).
- `getMembershipPlanId` / `getMembershipUser` join the student and membership
  in one round-trip.
- `getAdminDashboardData` combines all counts and the active-students histogram
  into one SQL statement.
- Student and professional dashboards no longer fetch the profile twice; the
  professional profile query returns the name/email needed by the dashboard.
- `getPlansWithFeatures` loads plans, included features, and all features in
  **one** JSON-aggregated statement; the plans page runs that catalog query
  concurrently with the session lookup.
- Register-workout page fetches exercises (with muscles) and assigned students
  concurrently and uses one query for the exercise catalog.

### 6. Optional next steps

- **Cache the shared catalog** (`plans` + `features`, `exercises` + `muscles`)
  with Next.js data cache (`use cache` / `unstable_cache`, tagged) and
  invalidate on `saveFeatureAction` / `deleteFeatureAction`. These reads are
  identical for every user and change rarely.
- **Push filtering into SQL** for `getWorkoutRequests` (filter by the
  professional's assigned students in the database instead of loading every
  request).
- **Pagination**: admin student/professional lists and workout-request lists are
  currently unbounded; add keyset/limit pagination as the gym grows.
- **Monitor with `pg_stat_statements`** (if available on the Supabase plan) and
  re-run `npm run db:perf` after schema/data changes.

## Free-tier notes

- Supabase free tier compute is small, but for this app's query shapes the
  bottleneck is latency + missing indexes, not CPU. Keep the dataset well under
  the free storage limit (the indexes above add only a few MB per 100k rows).
- Free projects can be paused after inactivity; the first request after a pause
  will be slow. Keep the project active if it is used for demos.
- Vercel Hobby lets you pick a function region; it must match your database
  region. Cold starts add time on top of database connection setup; warm
  function reuse and fewer/parallel round-trips are the main levers.
- The app talks to Postgres directly through Drizzle; Supabase Auth / RLS / REST
  are not in use. Do not enable the Supabase REST API for these tables.
