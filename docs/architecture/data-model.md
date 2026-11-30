# Data Model Reference

The canonical, detailed entity-relationship diagram, column definitions, enums, foreign-key behavior, and integrity rules live in [`../Database_model.md`](../Database_model.md).

The schema source is [`src/db/schema/`](../../src/db/schema/), exported through `src/db/schema/index.ts` and consumed by Drizzle. Update the canonical reference whenever a schema change materially alters relationships or business invariants.

The application currently models one gym per installation. There is no gym, branch, or tenant key in the schema; separate deployments must not be described as a shared multi-tenant service.
