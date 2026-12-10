# Testing and Quality Checks

## Current test coverage

The project uses Node's test runner through `tsx`. Unit tests cover date helpers, Zod validation schemas (including registration, student, and workout-request validation), and the workout-creation authorization policy. The policy tests cover anonymous callers, users without an approved professional profile, unassigned students, and the allowed assigned-student case. Run them with:

```bash
npm test
```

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

Integration tests live in `src/testing/` helpers: `getTestDb()`, `getTestClient()`, and
`truncateAllTables()` (run before each test to reset state). The test database is disposable:
never point `TEST_DATABASE_URL` at a development or production database.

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

The authorization tests exercise the policy used by workout creation, but do not yet connect to PostgreSQL or create a real Better Auth session. Component tests and end-to-end tests are not yet established. Integration tests for the database (constraints, cascades, and the query layer) are being added; see [Integration tests](#integration-tests) above. The current test suite does not imply production readiness. See [TODO.md](../../TODO.md#quality-and-security) for tracked testing and security work.
