# Product Roadmap

This is a high-level direction document, not a release schedule. The task-level status is maintained in [`TODO.md`](../../TODO.md). Priorities and dates should not be inferred from the order below.

## Current foundation

- Role-based registration and login, including optional Google sign-in.
- Student membership plan selection and creation of pending membership/payment records.
- Professional approval and workout creation.
- Student workout requests and workout-session logging.
- Basic role-specific dashboards and reference exercise/plan data.

See [Features Overview](features/overview.md) for current behavior and limitations.

## Near-term reliability and workflow completion

The current backlog points toward completing and verifying existing workflows before expanding scope:

- Audit and strengthen role/resource authorization across routes, queries, and Server Actions.
- Complete workout assignment, editing, session history, and related student request views.
- Improve dashboard actions and verify displayed metrics.
- Add integration and end-to-end coverage for important workflows.
- Address data privacy, error handling, date/time edge cases, and account/data lifecycle behavior.

## Possible product areas

The original proposal includes classes and attendance, payment-provider integration, financial operations, student progress/assessment, access control, CRM, reporting, and multi-unit support. These remain proposals until user needs, data requirements, and operational constraints are validated.

## Planning principles

- Stabilize and test existing workflows before describing them as production-ready.
- Separate workout-session history from physical gym attendance.
- Treat payment status as unverified until a provider and webhook flow are implemented.
- Validate the single-gym-per-install assumption before adding multi-unit or multi-tenant requirements.
- Use the backlog for concrete tasks; update this summary when priorities or product direction materially change.
