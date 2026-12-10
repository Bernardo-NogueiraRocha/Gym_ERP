# Testing and Quality Checks

## Current test coverage

The project uses Node's test runner through `tsx`. Unit tests cover date helpers, Zod validation schemas (including registration, student, and workout-request validation), and the workout-creation authorization policy. The policy tests cover anonymous callers, users without an approved professional profile, unassigned students, and the allowed assigned-student case. Run them with:

```bash
npm test
```

Integration tests exercise the application against a real PostgreSQL database: schema constraints and cascades, the query layer (memberships, payments, students/workouts), workout-creation authorization resolved from real data, and the Better Auth flows (sign-up, sign-in, session validation). They use the same runner and colocated `*.test.ts` convention.

Tests are colocated with the source as `*.test.ts`. Add focused tests beside a module when changing business rules or validation behavior.

## Integration tests

Integration tests run against a disposable PostgreSQL database named by `TEST_DATABASE_URL`
(see `.env.example`). They are colocated with the source like the unit tests and use the
same runner, but they are skipped automatically whenever `TEST_DATABASE_URL` is unset, so
`npm test` never requires a database.

```bash
npm run test:db:setup   # creates the test database and pushes the Drizzle schema
npm test                # runs unit + integration tests (integration skipped without TEST_DATABASE_URL)
```

Integration tests share helpers in `src/testing/`:

- `src/testing/db.ts` — connection, `truncateAllTables()` (run in `beforeEach`), Postgres
  error-code assertions, and the in-process `DATABASE_URL` redirect that points the app's
  `getDb()` at the test database. Import it **first** in any integration test file.
- `src/testing/fixtures.ts` — builders for users, students, professionals, plans,
  memberships, assignments, workouts, items, exercises, and muscles.
- `src/testing/env.ts` — backfills the server environment variables required to import
  modules like `src/lib/auth.ts` with throwaway test values.

The test database is disposable: never point `TEST_DATABASE_URL` at a development or
production database. Test files must run with file-level concurrency of 1 (already set in
the npm scripts) because they share one database.

## Before submitting a change

Run the checks relevant to the change; for a general change, run:

```bash
npm test
npm run lint
npm run build
```

Changes involving PostgreSQL should also be exercised against a local development database. Do not run seed or migration commands against a production database as part of ordinary testing.

## Testing guidance

- Prefer deterministic unit tests for pure helpers and schema validation.
- For database behavior, verify transactions, constraints, and deletion behavior against a disposable database.
- For authorization changes, test both allowed and denied roles/resources at the server boundary. UI visibility alone is not a sufficient test.
- For forms, cover invalid input, server errors, and successful submission behavior.
- For date and time behavior, include timezone-sensitive boundaries and use the shared helpers in `src/lib/dates.ts` where appropriate.
- Never use real user data, production credentials, or real payment credentials in tests.

## Known gaps

The authorization policy, database constraints and cascades, the query layer, workout-creation authorization against real data, and Better Auth sign-up/sign-in/session flows are now covered by integration tests. Not yet established: component tests, HTTP-level and end-to-end browser tests, and full Server Action invocation (actions need the Next request context; the covered authorization and query layers are where those decisions live). The current test suite does not imply production readiness. See [TODO.md](../../TODO.md#quality-and-security) for tracked testing and security work.
