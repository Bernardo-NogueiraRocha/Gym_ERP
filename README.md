# Gym ERP

Gym ERP is a web-based management system for fitness centers. It brings together member, professional, workout, membership, and payment workflows, with role-specific dashboards for administrators, professionals, and students.

## Features

### Authentication and Access Control
- User registration and sign-in.
- Google sign-up and login, including a complete-registration step for students and professionals.
- Explicit linking of Google to existing password accounts.
- Session management and password recovery.
- Role-based access control.

### Gym Management
- Student and professional registration, with administrator approval for professionals.
- Membership plans.
- Class and schedule schema groundwork; operational workflows are not complete.

### Workout Management
- Student workout requests.
- Professional workout registration and editing.
- Workout session logging and history

### Financial Management
- Membership subscription records and payment schedules (no external payment collection).
- Payment status fields and account display.
- Expense tracking and financial reporting are not complete workflows yet.

> The application is under active development. Some workflows and dashboard capabilities are incomplete; see [TODO.md](TODO.md).

## Architecture Overview

Gym ERP uses a Next.js application with TypeScript
for its frontend and server-side functionality.

PostgreSQL provides persistent storage, with Drizzle ORM
handling database queries and schema management.

Better Auth manages authentication and session handling,
while application-level authorization controls access
according to user roles.

## Requirements

- Node.js and npm (or Bun).
- Docker and Docker Compose for the local PostgreSQL database, or for running the full Compose stack.

## Getting started

### Run the app locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` in the project root. Copy `.env.example` and fill in `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `RESEND_API_KEY`, and `EMAIL_FROM`. Keep real credentials private; do not commit `.env.local`. Google sign-up and login are optional; set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` together to enable them.

3. Start PostgreSQL:

   ```bash
   docker compose up -d postgres
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000).

The project also supports Bun: use `bun install` and `bun run dev` instead of the npm commands.

### Run the full Compose stack

After configuring `.env.local` (required by the Compose app service), run:

```bash
docker compose up -d --build
```

This starts PostgreSQL and the containerized application on port 3000. To stop the services, run `docker compose down`. The database data is stored in the `postgres_data` Docker volume.

## Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the application for production |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npm run db:push` | Push the Drizzle schema to the configured database |
| `npm run db:generate` | Generate Drizzle migration files |
| `npm run db:studio` | Open Drizzle Studio |
| `npm run db:init` | Insert missing reference data (non-destructive; safe in production) |
| `npm run db:seed` | **Destructive** development seed; requires `ALLOW_DESTRUCTIVE_SEED=1` and refuses to run in production |
| `npm run db:perf:setup` | Create/refresh a disposable local synthetic dataset for benchmarking |
| `npm run db:perf` | Read-only database performance benchmark (see [docs/performance.md](docs/performance.md)) |
| `npm run db:perf:clear` | **Destructive** drop the disposable performance-testing database |
| `npm test` | Run unit and integration tests |

## Roles

| Role | Current focus |
| --- | --- |
| Administrator | Student and professional metrics, with administrative workflows in progress |
| Professional | Pending approval until an administrator verifies the account; then view assigned students and register workouts |
| Student | View current workouts, request workouts, and access account and membership information |

## Technology

- Next.js and TypeScript
- React and Tailwind CSS, with shadcn/ui components
- PostgreSQL and Drizzle ORM
- Better Auth
- Zod for validation
- Docker Compose for local development

## Project documentation

- [Documentation index](docs/README.md) — documentation map and conventions
- [TODO.md](TODO.md) — current backlog and project priorities
- [CHANGELOG.md](CHANGELOG.md) — notable project changes
- [`docs/deployment.md`](docs/deployment.md) — environment variables, database, email, and release checklist
- [`docs/product/`](docs/product/) — vision, current features, and proposed direction
- [`docs/architecture/`](docs/architecture/) — architecture, authorization, and design decisions
- [`docs/Database_model.md`](docs/Database_model.md) — current database schema reference
- [`docs/development/`](docs/development/) — local setup, testing, and contribution guidance

## License

No license has been specified yet.
