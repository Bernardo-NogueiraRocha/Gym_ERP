# System Design

This file is a short entry point to the current design, not an independent architecture specification. The deployed design should follow the code and the maintained architecture documents; earlier references to AWS CloudFront, Redis/ElastiCache, and AWS RDS described a proposal and are not current implementation decisions.

## Current design

- **Web application:** Next.js App Router with React and TypeScript.
- **Application operations:** Next.js Server Actions and server-side query modules.
- **Persistence:** PostgreSQL accessed with Drizzle ORM.
- **Authentication:** Better Auth, backed by the same PostgreSQL database.
- **External services:** Resend for password-reset email; Google OAuth is optional.
- **Hosted target:** Vercel for the Next.js application and Supabase-hosted PostgreSQL, using a compatible transaction-pooler connection.
- **Local development:** Docker Compose can run PostgreSQL and the application.

There is no separate Redis cache or standalone backend service in the current code. Workout/session writes and membership/payment-record creation use database transactions where required.

## Boundaries and limitations

- Authorization is implemented in application code; database RLS is not the authorization layer used by this app.
- The database schema models one gym per installation. It does not currently provide multi-tenant isolation or multi-location support.
- A workout session records a training activity; it is not a verified physical gym-attendance event.
- Hosted deployment, backups, monitoring, recovery, and production readiness require operational verification. See [Deployment](deployment.md).

For details, see [Architecture Overview](architecture/overview.md), [Authentication and Authorization](architecture/authentication-and-authorization.md), and [Database Model](Database_model.md).
