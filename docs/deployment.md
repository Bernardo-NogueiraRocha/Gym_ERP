# Deployment

This document covers deploying Gym ERP (Next.js on Vercel + PostgreSQL on
Supabase) and the checks that must pass before real users are allowed in.

## Required environment variables

Copy `.env.example` and set every value per environment (Production and
Preview) in the Vercel project settings.

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string. On Supabase use the transaction pooler (port `6543`); the client already sets `prepare: false` and `max: 1`. |
| `BETTER_AUTH_SECRET` | Yes | Long random string (`openssl rand -base64 32`). Rotating it signs everyone out. |
| `BETTER_AUTH_URL` | Yes | Full origin of the deployment, for example `https://gym.example.com`. |
| `NEXT_PUBLIC_APP_URL` | Yes | Same origin, exposed to the browser. |
| `RESEND_API_KEY` | Yes | Required for password reset emails; sign-in does not depend on it. |
| `EMAIL_FROM` | Yes | Address on a domain verified in Resend, for example `Gym ERP <no-reply@example.com>`. `onboarding@resend.dev` only delivers to the Resend account owner. |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client ID. Required together with the secret to enable Google sign-up and login. |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth client secret. Required together with the client ID. |
| `SEED_DEFAULT_PASSWORD` | No | Password for development seed accounts. Never set it in production. |
| `DB_POOL_MAX` | No | Connection pool size per server instance. Defaults to `2` on Vercel and `4` locally. Keep it at least `2` with Supabase's transaction pooler and avoid large serverless values. |
| `DB_PREPARE` | No | Force prepared statements (`true`/`false`). By default disabled on port `6543` (transaction pooler) and enabled otherwise. |

Function regions are configured in `vercel.json`. The current value (`pdx1`,
US West) should match the Supabase database region (`us-west-2`). If you
migrate the Supabase project to another region, update `vercel.json` and all
`DATABASE_URL` values together; see [Database performance](performance.md).

The application validates these lazily: a missing variable produces a clear
error the first time the related feature is used, instead of a silent failure.

## Database

The app connects directly to PostgreSQL with Drizzle ORM. Better Auth also uses
that database connection; **Supabase Auth and its RLS policies are not in use**.
Consequences:

- Row Level Security on `auth.*` does not protect application tables.
- Keep `DATABASE_URL` and any Supabase service-role key server-side only.
- Do not enable the Supabase REST/GraphQL API for these tables unless RLS is
  configured deliberately.
- Verify the database role used by the app has only the privileges it needs.

### Apply the schema

```bash
npm run db:generate   # optional, if you keep migration files
npm run db:push       # applies src/db/schema to the configured database
```

The schema includes indexes for foreign keys, filters, and sort columns used by
the application queries. Applying the schema to an existing database adds
those indexes; the benchmark in [Database performance](performance.md) prints
the exact `CREATE INDEX` DDL and audits coverage.

The `memberships` table has a partial unique index
(`memberships_one_live_per_student`) enforcing at most one `pending` or
`active` membership per student. Before pushing it to a database that already
has data, check for conflicts:

```sql
select student_id, count(*)
from memberships
where status in ('pending', 'active')
group by student_id
having count(*) > 1;
```

Resolve any rows before applying the index, otherwise `db:push` will fail.

### Seed data

- `npm run db:init` — **safe in production.** Inserts missing reference data
  (plans, features, muscles, exercises and their stimulus links) and never
  deletes or updates existing rows.
- `npm run db:seed` — **destructive.** Deletes every row in the database and
  inserts development fixtures. It refuses to run with `NODE_ENV=production`
  and additionally requires `ALLOW_DESTRUCTIVE_SEED=1`. Never point it at the
  production database.

## First deployment

1. Create the Vercel project and set the environment variables above for
   Production **and** Preview.
2. Provision the Supabase database and copy the transaction-pooler connection
   string into `DATABASE_URL`.
3. Apply the schema (`npm run db:push` locally against the production database,
   or a controlled migration job).
4. Run `npm run db:init` once to create the plan/feature/exercise catalog.
5. Deploy. Open the deployment URL and run the smoke tests below.
6. Create the first administrator deliberately (see below); public sign-up creates
   students and pending professional accounts, never administrators.

## Email (Resend)

1. Add and verify the sending domain in Resend (SPF and DKIM records).
2. Set `EMAIL_FROM` to an address on that domain.
3. Request a password reset for a real mailbox and confirm delivery. The
   application now surfaces Resend errors instead of reporting success, so a
   failed send appears as an error to the user.

## Google OAuth

1. Create an OAuth client in Google Cloud Console.
2. Add the authorized redirect URI for each environment:
   - Local: `http://localhost:3000/api/auth/callback/google`
   - Production: `https://<your-domain>/api/auth/callback/google`
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` together. If both are
   absent the Google buttons are hidden; if only one is set the application
   reports a configuration error.
4. New Google users are sent to `/complete-registration` to choose a student
   or professional profile. Professional accounts remain pending until an
   administrator approves them on `/verify-professionals`.
5. Existing password accounts are not linked implicitly. Sign in with the
   password first and use **Link Google** on the account page.

## Administrator accounts

Public registration creates students or professional accounts awaiting approval
(`role` defaults to `student`). It never creates administrators. To create the
first administrator, promote an existing account manually:

```sql
update "user" set role = 'admin' where email = 'you@example.com';
```

Do not add self-service administrator registration.

## Post-deploy smoke tests

- [ ] Sign up with a blank phone number; the account is created and `phone` is `NULL`.
- [ ] Sign up with an existing CPF; see a field error and no orphaned `user` row.
- [ ] Sign up with Google as a student, complete the CPF step, and reach `/plans`.
- [ ] Sign up with Google as a professional, confirm the pending state, and approve it as an admin.
- [ ] Sign in with Google as an existing Google user; the dashboard loads without repeating onboarding.
- [ ] Sign in with Google using an email registered with a password; see the linking message, then link Google from `/account`.
- [ ] Cancel the Google consent screen; a friendly error appears instead of a raw provider message.
- [ ] Sign in and out; the session cookie is set and cleared.
- [ ] Request a password reset for a real mailbox; the email arrives.
- [ ] Subscribe to a plan once; the membership is `pending` with one payment per installment.
- [ ] Subscribe again; the request is rejected as a duplicate.
- [ ] Submit a workout request; the row belongs to the signed-in student.
- [ ] As a professional, register a workout only for an assigned student.
- [ ] `curl https://<deployment>/api/students` returns `404` (the route was removed).
- [ ] Check that no request/console output contains passwords, tokens, CPF, or phone numbers.

## Troubleshooting Vercel traffic

- `304` responses are normal conditional-cache revalidations, not errors. They
  often come from `<Link>` prefetch requests. The navbar and auth-sensitive
  links (`/`, `/plans`, `/account`, `/sign-out`) opt out of prefetching so
  visiting one page does not trigger background renders, database queries, or
  redirects for those routes.
- If `/plans` returns `500` with `57014 canceling statement due to statement
  timeout`, verify `DATABASE_URL` reaches the production database, the schema
  is pushed (`npm run db:push`), and reference data exists (`npm run db:init`).
  Plans now load in a single catalog query with `fetch_types: false` to avoid
  cold-start contention; if timeouts persist on the transaction pooler, check
  the Supabase region/activity (free projects pause after inactivity) or try
  the session-mode pooler with `DB_POOL_MAX=2`.
- If `/sign-out` appears in logs without a user clicking it, it is usually a
  stale deployment prefetching the link; the current code disables prefetching
  for sign-out links.

## Logs and sensitive data

- Never log parsed form data, sessions, or `error.message` from database
  drivers: they can include SQL parameters (CPF, phone) or session tokens.
- If a deployment ever logged those values, review who could read the logs and
  rotate `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, and the database password.

## Rollback

- Vercel keeps previous deployments; promote the last known-good one.
- Schema changes should be backward compatible for one deploy cycle so an
  application rollback does not require a database rollback.
