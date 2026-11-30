# Membership Management

## Status

Implemented in part. Plan browsing and membership-record creation are available; external payment collection, renewals, cancellation, and complete financial operations are not implemented.

## Actors

- **Student:** views available plans, selects a plan, and views their membership/payment-schedule information.
- **Administrator:** manages plan features through the current administration workflow. Broader plan and membership administration remains limited.

## Current workflow

1. A student views the available plan catalog and its features.
2. The student selects a plan and submits the subscription action.
3. The server identifies the student from the authenticated session and checks the student profile and plan.
4. The application rejects a student who already has a pending or active membership.
5. In a database transaction, it creates a `pending` membership and payment records for the plan's billing-cycle installments.
6. The account page can display membership and payment-schedule information.

The database's partial unique index also enforces at most one pending or active membership per student.

## Important limitations

- The checkout flow does not charge a payment method. Payment rows are records with a pending status, not confirmation from a payment processor.
- There is no provider webhook or recurring-billing integration.
- A fully automated lifecycle for activation, renewal, freeze, cancellation, overdue handling, refunds, and reconciliation is not available.
- Discounts and contract storage are represented in the schema but are not a complete management workflow.

## Related data

`plans` define the billing cycle and base price. `memberships` link a student to a plan and include dates/status. `payments` record amounts, due dates, payment dates, and statuses. The schema is detailed in the [Database Model](../../Database_model.md).

## Planned work

Provider integration, webhook verification, payment and expense workflows, and financial metrics are listed in [`TODO.md`](../../../TODO.md#memberships-and-payments). These are planned, not current capabilities.
