# Local Development Setup

## Requirements

- Node.js and npm (or Bun).
- Docker and Docker Compose for the local PostgreSQL service.
- Git.

## 1. Install dependencies

```bash
npm install
```

The project also supports Bun (`bun install` and `bun run <script>`).

## 2. Configure environment variables

Copy `.env.example` to `.env.local` and set the values for your local environment. At minimum, configure `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `RESEND_API_KEY`, and `EMAIL_FROM`. Google sign-in is optional; configure both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, or leave both unset.

Never commit `.env.local` or paste real credentials into issues or documentation. The example file contains placeholders, not usable secrets. Variable descriptions and deployment-specific notes are in [Deployment](../deployment.md#required-environment-variables).

## 3. Start PostgreSQL

For the local database service defined in Docker Compose:

```bash
docker compose up -d postgres
```

The Compose service uses a local development database and persists data in the `postgres_data` volume. Do not reuse its development credentials in a public deployment. Prefer this local database during development; connecting local dev to a remote Supabase database adds network round-trip latency to every query (see [Database performance](../performance.md)).

## 4. Apply the database schema and reference data

```bash
npm run db:push
npm run db:init
```

`db:push` applies the current Drizzle schema to the database configured by `DATABASE_URL`. `db:init` inserts missing catalog/reference records. For disposable development fixtures, `npm run db:seed` is destructive and requires `ALLOW_DESTRUCTIVE_SEED=1`; verify the target database before running it.

## 5. Run the application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To run the full containerized app and database instead, see the root [README](../../README.md#run-the-full-compose-stack).

## Common commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run lint` | Run ESLint |
| `npm test` | Run the unit test suite |
| `npm run build` | Create a production build |
| `npm run db:check` | Check database connectivity |
| `npm run db:push` | Apply the current Drizzle schema |
| `npm run db:generate` | Generate Drizzle migrations |
| `npm run db:studio` | Open Drizzle Studio |
| `npm run db:init` | Insert missing reference data |
| `npm run db:seed` | Destructive development seed; use only on a disposable database |
| `npm run db:perf:setup` | Create/refresh a disposable local synthetic database for performance testing |
| `npm run db:perf` | Read-only database performance benchmark (see [Database performance](../performance.md)) |
| `npm run db:perf:clear` | Destructive: drop the disposable performance database (`--url` to override target) |

## Troubleshooting

- **Missing environment variable:** Confirm `.env.local` exists and contains the required local values. Configuration is validated lazily when the relevant feature runs.
- **Database connection failure:** Check that the PostgreSQL service is healthy and `DATABASE_URL` points to the expected database and port.
- **Google OAuth callback error:** Add `http://localhost:3000/api/auth/callback/google` to the OAuth client's authorized redirect URIs and configure both Google variables.
- **Password reset email not delivered:** Confirm the Resend key and sender configuration. A real sender domain must be verified with Resend; their test sender has delivery restrictions.
