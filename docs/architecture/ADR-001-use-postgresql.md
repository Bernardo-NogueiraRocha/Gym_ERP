# ADR-001: Use PostgreSQL as the Primary Database

## Status

Accepted

## Context

Gym ERP manages interconnected entities, including users, students, professionals, workout plans, memberships, payments, and subscriptions.

These entities require reliable relationships and consistent updates.

## Decision

Use PostgreSQL as the primary relational database.

## Alternatives Considered

- PostgreSQL
- MySQL
- MongoDB

## Rationale

PostgreSQL provides:

- ACID transactions.
- Foreign key constraints and referential integrity.
- Relational modeling and SQL queries.
- Support for complex queries and aggregations.
- Indexing and extensibility features.

Its relational model fits the relationships and transactional requirements of the application.

## Consequences

### Positive

- Strong consistency guarantees within database transactions.
- Explicit relationships between domain entities.
- Mature ecosystem and tooling.
- Suitable for operational and analytical queries.

### Trade-offs

- Relational schema changes require migration management.
- Database availability and connection management must be considered during deployment.
- Scaling and operational maintenance require additional planning.

## Related Decisions

- Drizzle ORM integration.
- Docker-based local development environment.