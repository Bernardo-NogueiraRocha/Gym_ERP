# Contributing

Gym ERP is an active learning project. Contributions should preserve the distinction between implemented behavior and future product ideas, and should not claim production readiness for unverified workflows.

## Suggested workflow

1. Review the current [backlog](../../TODO.md) and relevant product/architecture docs.
2. Keep a change focused. For behavior changes, include validation and authorization at the server boundary.
3. Add or update tests for changed rules and edge cases.
4. Update the relevant documentation when behavior, configuration, schema, or deployment assumptions change.
5. Run the checks described in [Testing](testing.md).
6. Review the diff for credentials, personal data, generated files, and unrelated changes before committing.

## Project conventions

- Use the existing Next.js App Router, TypeScript, Drizzle, Zod, and Better Auth patterns unless a design decision explicitly changes them.
- Treat values received from the browser as untrusted. Resolve identity from the server-side session and authorize access to the requested resource.
- Keep server secrets and database access on the server. Do not log passwords, tokens, full form payloads, or sensitive personal data.
- Use schema validation for untrusted inputs and safe, user-facing error messages for expected failures.
- Keep database schema exports in sync through `src/db/schema/index.ts` and update the [database model](../Database_model.md) when relationships or constraints change.
- Avoid destructive database actions except on a clearly disposable local database.

## Pull request checklist

- [ ] The change matches current product scope or clearly labels proposed behavior.
- [ ] Authorization is enforced on the server for affected operations.
- [ ] Tests cover the changed behavior, including relevant denied/error cases.
- [ ] `npm test`, `npm run lint`, and (when practical) `npm run build` pass.
- [ ] Documentation and `TODO.md` are updated if needed.
- [ ] No secrets, personal data, or unrelated generated files are included.

There is no mandatory commit-message format or release process defined yet.
