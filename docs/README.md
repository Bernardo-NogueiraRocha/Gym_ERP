# Documentation

This directory contains product, architecture, development, and interface documentation for Gym ERP. The repository is an active learning project with a longer-term product ambition, so documents distinguish current behavior from proposals.

## Start here

- [Product vision](product/vision.md) — purpose, audience, and principles.
- [Current features](product/features/overview.md) — implemented workflows and role requirements.
- [Developer setup](development/setup.md) — run the application locally.
- [Architecture overview](architecture/overview.md) — application and service boundaries.
- [Deployment](deployment.md) — current hosted deployment plan and operational checks.
- [Database model](Database_model.md) — current tables, relationships, and integrity rules.
- [Database performance](performance.md) — benchmark, indexes, and local/Vercel/Supabase tuning.

## Documentation map

### Product

- [`product/`](product/) describes the problem, target users, value proposition, and product direction.
- [`product/features/`](product/features/) documents current workflows and separately identifies planned behavior.
- [`product/initial_idea.md`](product/initial_idea.md) is an English translation of the original broad proposal. It is source material, not a specification of implemented features.
- [`product/roadmap.md`](product/roadmap.md) summarizes direction. [`../TODO.md`](../TODO.md) is the task-level backlog and should be treated as the source of truth for task status.

### Architecture and operations

- [`architecture/`](architecture/) documents the code architecture, authorization model, and decisions.
- [`Database_model.md`](Database_model.md) is the canonical detailed schema reference. [`architecture/data-model.md`](architecture/data-model.md) links to it.
- [`deployment.md`](deployment.md) is the current hosted deployment guide. Local Docker Compose is documented in the root [README](../README.md).
- [`performance.md`](performance.md) documents the read-only database benchmark and performance tuning guidance.

### Development and interface

- [`development/`](development/) contains setup, testing, and contribution guidance.
- [`frontend/`](frontend/) describes dashboard and design-system direction. Design notes may be aspirational; verify current UI in the application.

## Writing conventions

- Use **Implemented**, **In progress**, **Proposed**, or **Exploratory** when a feature's maturity could be misunderstood.
- Describe observed application behavior as current; label assumptions, future ideas, and unresolved decisions explicitly.
- Avoid documenting secrets, real personal data, or credentials. Refer to variable names, never their values.
- When documentation and code disagree, verify the implementation and update the relevant document. Keep the README, `TODO.md`, and deployment instructions consistent.
- Prefer relative links and point task-level work to `TODO.md` rather than maintaining duplicate checklists.
