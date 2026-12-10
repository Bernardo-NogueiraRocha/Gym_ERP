# AGENTS.md

## Project overview

Gym ERP is a Next.js App Router application using TypeScript, React, PostgreSQL, Drizzle ORM, Better Auth, and Zod. It manages gym workflows for administrators, professionals, and students.

Treat the code and current documentation as the source of truth. The project is under active development: distinguish implemented behavior from proposed or incomplete features. Check `TODO.md` and relevant docs before extending a workflow.

## Project structure

- `src/app/` — App Router pages, layouts, route handlers, and Server Actions.
- `src/components/` — shared and feature-specific React components.
- `src/db/schema/` — Drizzle schema definitions and exports.
- `src/lib/` — authentication, authorization, queries, helpers, and shared types.
- `src/schemas/` — Zod validation schemas.
- `docs/` — product, architecture, development, and deployment documentation.

Use the existing patterns and keep changes focused. Avoid introducing new infrastructure or architectural layers without an explicit requirement.

## Security and data handling

- Treat all browser-provided values as untrusted. Validate them at the server boundary.
- Resolve the acting user from the server-side Better Auth session; never trust a client-supplied user ID as identity.
- Enforce role, profile, approval, and resource-ownership checks in server-side pages, queries, and Server Actions. UI visibility is not authorization.
- Keep database access, secrets, and server-only integrations on the server.
- Do not log or expose passwords, tokens, credentials, full sensitive form payloads, or personal data. Return safe, user-facing errors for expected failures.
- Never add real secrets or personal data to source files, tests, documentation, or commits. Use `.env.example` for placeholders; do not commit `.env.local`.

## Database changes

- Follow the existing Drizzle patterns. Keep schema exports in `src/db/schema/index.ts` in sync.
- When changing relationships, constraints, or schema behavior, update `docs/Database_model.md` and any relevant architecture documentation.
- Treat database commands as potentially destructive. Do not run `db:push`, seed, or other data-changing commands against production or an unknown database.
- `npm run db:seed` is destructive and should only be used with explicit authorization on a disposable development database. Verify the target before running it.

## Validation and tests

- Use Zod schemas for untrusted input and follow existing validation patterns.
- Add or update focused tests for changed business rules, validation, authorization, and important edge cases. Tests are colocated as `*.test.ts`.
- Authorization tests should cover both permitted and denied cases at the server boundary; hiding a control in the UI is not sufficient.
- Use the shared date helpers in `src/lib/dates.ts` where appropriate, and cover timezone-sensitive boundaries when changing date behavior.
- Do not use production credentials, real user data, or real payment credentials in tests.

Useful checks:

```bash
npm test
npm run lint
npm run build
```

Run the checks relevant to the change. For a general change, run all three when practical. Database-related behavior should be tested only against a local, disposable development database.
### Documentation and generated files
- Update relevant documentation when behavior, configuration, schema, or deployment assumptions change.
- Label features as implemented, in progress, proposed, or exploratory when their status could be misunderstood.
- Keep README.md, TODO.md, and deployment instructions consistent with the implementation.
- Avoid editing generated files and build output, including .next/ and next-env.d.ts, unless the task specifically requires it.
- Review the final diff for secrets, personal data, generated files, and unrelated changes.