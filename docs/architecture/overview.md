# Architecture Overview

## Current system

Gym ERP is a server-rendered Next.js application. Route pages and React components form the presentation layer; Next.js Server Actions implement application operations; Drizzle ORM accesses PostgreSQL. Better Auth uses the same PostgreSQL database for identity, accounts, and sessions. Resend sends password-reset email, and Google OAuth is optional.

```mermaid
flowchart LR
    User[Browser] --> Next[Next.js app]
    Next --> Pages[App Router pages and React components]
    Pages --> Actions[Server Actions and server-side queries]
    Actions --> Drizzle[Drizzle ORM]
    Drizzle --> DB[(PostgreSQL)]
    Actions --> Auth[Better Auth]
    Auth --> DB
    Auth --> Email[Resend email]
    Auth -. optional sign-in .-> Google[Google OAuth]
```

The project does not currently use a separate backend service, Redis cache, or a public REST API for application data. Do not infer these components from older design notes.

## Request and data flow

1. A user navigates to an App Router page or submits a form.
2. Server-rendered pages and Server Actions read the Better Auth session on the server.
3. Actions validate submitted data and resolve the acting user from that session; client-supplied identity is not authoritative.
4. Application code checks the user's profile and role-specific rules, then queries or changes PostgreSQL through Drizzle.
5. Mutations may revalidate the relevant Next.js routes so updated data is shown.

The browser communicates with the Next.js application. Database credentials and server-only integrations must stay on the server.

## Authentication and authorization

Better Auth provides email/password authentication, sessions, password reset, and optional Google sign-in. Role and resource authorization are application responsibilities; a valid session alone does not grant access to every operation. See [Authentication and Authorization](authentication-and-authorization.md) for the detailed model and known gaps.

## Data model

PostgreSQL is the relational system of record. Better Auth tables use text identifiers, while application entities generally use UUIDs. See the canonical [Database Model](../Database_model.md).

## Deployment

The current hosted deployment plan is Next.js on Vercel with PostgreSQL hosted by Supabase, using its transaction pooler where appropriate. Local development can use the PostgreSQL service in Docker Compose. See [Deployment](../deployment.md) and the root [README](../../README.md).

AWS, Redis, multi-tenant hosting, and multi-unit gym support are not part of the implemented architecture. Revisit these only through an explicit design decision.
