# Dashboard Overview

The application renders role-specific dashboards from the authenticated user's role. The current dashboards provide a starting point and should not be described as complete operational consoles.

## Student dashboard

- Shows current workouts and their exercises.
- Shows workout-session history and a calendar based on recorded session dates.
- Provides paths to request workouts and access membership/account information through the application navigation.
- If the student profile lookup does not find a student, the dashboard offers a route to explore plans.

## Professional dashboard

- Shows an approval-pending state until an administrator verifies the professional account.
- For an approved professional, displays the assigned student roster and a route to register a workout.
- The dashboard's student list is based on the professional/student assignment relation. The workout creation action currently has an assignment enforcement gap; see [Workout Management](../product/features/workout-management.md).

## Administrator dashboard

- Displays student counts by active, suspended, and cancelled status, professional count, and a chart of active students by account-creation date.
- Links to professional verification and plan-feature management.
- Includes a shortcut to assign active unassigned students to approved professionals.
- Some visible actions and metrics are incomplete or prototype-level; validate them before using them for operational decisions.

## Design and implementation notes

- Dashboard data is loaded by server components and server-side queries.
- Keep role checks and resource authorization on the server; dashboard visibility is not an authorization control.
- Distinguish recorded workout sessions from physical attendance and occupancy. The current app does not measure real-world gym occupancy.
- See the [design system](design-system.md), [features overview](../product/features/overview.md), and the dashboard-related items in [`TODO.md`](../../TODO.md).
