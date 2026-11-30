# Authentication and Authorization

## Authentication

Better Auth is configured in [`src/lib/auth.ts`](../../src/lib/auth.ts), with its Drizzle adapter connected to PostgreSQL. The app supports:

- Email/password registration and sign-in.
- Password-reset email through Resend.
- Optional Google OAuth when both Google credentials are configured.
- Explicit Google account linking for an existing password account; implicit linking is disabled.
- Server-side session lookup through `getSession()` in `src/lib/auth-server.ts`.

Authentication establishes the user's identity. It does not by itself authorize access to a student, professional, or administrator operation.

## Roles and profiles

The `user.role` enum currently contains `student`, `professional`, and `admin`. Student and professional profiles are stored separately and linked to the Better Auth user. Public registration must not let a user assign themselves the administrator role. New professional accounts require administrator approval before professional-only workflows are available.

## Authorization expectations

- Resolve the acting user from the server-side session, not from an ID supplied by the browser.
- Check both the user's role/profile and the target resource before reading or changing private data.
- Check professional approval for professional-only operations.
- Keep authorization checks in server-side pages, queries, and Server Actions; hiding a UI control is not an access-control boundary.
- Return safe errors and do not log credentials, tokens, or sensitive personal data.

## Current implementation notes and gaps

- `src/proxy.ts` checks for a session cookie on `/` only. A cookie check is not a substitute for validating a session and authorizing each server-side operation.
- `createWorkoutAction` checks that the professional is approved, that the student exists, and that the professional is assigned to the student. The authorization policy has unit tests; a PostgreSQL/Better Auth integration test is still needed.
- The student dashboard and several operations perform resource checks server-side; continue auditing all protected routes and actions. See the security items in [`TODO.md`](../../TODO.md).
- Account deletion and dependent-data cleanup are not documented as complete; see the backlog before describing the lifecycle as supported.

## Sign-in flow

```mermaid
sequenceDiagram
    actor User
    participant Browser
    participant App as Next.js application
    participant Auth as Better Auth
    participant DB as PostgreSQL
    User->>Browser: Submit sign-in
    Browser->>App: Auth request
    App->>Auth: Validate credentials or OAuth callback
    Auth->>DB: Read/write user, account, and session
    DB-->>Auth: Result
    Auth-->>Browser: Session cookie
    Browser->>App: Request protected page/action
    App->>Auth: Validate session server-side
    Auth-->>App: User identity and role
```

## Related references

- [Deployment and environment configuration](../deployment.md)
- [Database model](../Database_model.md)
- [Architecture overview](overview.md)
