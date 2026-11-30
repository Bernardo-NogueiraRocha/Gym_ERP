# Initial Product Proposal

This document is an English translation of the original Portuguese project brief. It records the broad initial idea and is not a description of the current implementation or a committed roadmap.

## Gym management ERP

The goal is to develop a modern, responsive ERP for gyms, initially useful to independent gyms and potentially adaptable to organizations with multiple locations. The proposal is to centralize gym operations in one system, including member management, plans, finance, workouts, assessments, classes, access control, and administrative indicators.

## Proposed capabilities

### Member management

- Complete member registration.
- Photos, documents, contact details, and address.
- Enrollment history.
- Statuses such as active, overdue, suspended, or cancelled.
- Change history and notes.

### Plans, memberships, and contracts

- Monthly, quarterly, semiannual, and annual plans.
- Enrollment, renewal, cancellation, and membership freezes.
- Discounts and promotions.
- Contract generation and management.
- Automatic due-date tracking.

### Finance

- Accounts payable and receivable.
- Cash-flow tracking.
- Income and expenses.
- Overdue-payment tracking.
- Financial reports.
- Data export.

### Payments

Potential payment-provider integrations for:

- Pix.
- Credit cards.
- Recurring charges.
- Bank slips (if available through the provider).
- Automatic payment confirmation through webhooks.

### Access control

Potential integrations with:

- Turnstiles.
- QR codes.
- Biometrics.
- Facial recognition, where supported.

The original proposal envisioned allowing or blocking access based on membership status, overdue payments, schedule, and authorized location.

### Workouts

- Exercise catalog.
- Workout plans.
- Sets, repetitions, weights, and rest periods.
- Workout templates.
- Workout history.
- Professional-to-student assignment.

### Physical assessments

- Weight, height, and BMI.
- Body-fat percentage.
- Body measurements.
- Progress photos.
- Historical records and comparison charts.

### Schedule and classes

- Class types and activities.
- Professionals and schedules.
- Capacity limits.
- Reservations and cancellations.
- Waitlists.
- Attendance records.

### Staff and permissions

Potential roles include:

- Administrator.
- Manager.
- Receptionist.
- Finance staff.
- Fitness professional.
- Student/member.

Each role would have specific permissions.

### Customer relationship management (CRM)

- Lead records and lead source.
- Trial classes.
- Sales pipeline.
- Follow-ups.
- Lead-to-member conversion.
- Cancellation reasons.

### Dashboard and reports

Potential indicators include:

- Active members.
- New memberships.
- Cancellations.
- Overdue payments.
- Monthly revenue and average revenue per member.
- Churn.
- Attendance frequency.
- Best-selling plans.
- Peak usage times.
- Lead conversion.

### Multiple locations

- Location records.
- Members and staff by location.
- Plans valid at selected locations.
- Separate or consolidated finances.
- Reports by location.
- Member transfers between locations.

### Student/member portal

Members could:

- View their plan and payments.
- View workouts and assessments.
- Track progress and attendance.
- Reserve classes.
- Update personal information.

## Proposed technical qualities

- Responsive web application.
- Structured backend/API.
- Relational database.
- Authentication and authorization.
- Audit logs and backups.
- Security and Brazilian data-protection (LGPD) considerations.
- Organized, documented code.
- Room for future integrations and a mobile application.

## Scope note

Many capabilities above are not implemented. The current application focuses on authentication and role profiles, plan/membership records, professional approval, workout requests, workout planning, and workout-session logging. See the [current feature overview](features/overview.md) and [roadmap](roadmap.md) for the current status.
