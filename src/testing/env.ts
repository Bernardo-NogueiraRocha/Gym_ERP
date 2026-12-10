/**
 * Backfills server environment variables required to import application
 * modules (src/lib/env.ts validates lazily but `src/lib/auth.ts` validates at
 * import time). Existing values are never overridden: `.env.local` wins when
 * present. Values here are throwaway test defaults, never real credentials.
 */
process.env.DATABASE_URL ??= 'postgresql://placeholder:placeholder@localhost:5432/placeholder';
process.env.BETTER_AUTH_SECRET ??= 'test-only-secret-not-for-production-0123456789';
process.env.BETTER_AUTH_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_APP_URL ??= 'http://localhost:3000';
process.env.RESEND_API_KEY ??= 're_test_placeholder_key';
process.env.EMAIL_FROM ??= 'Gym ERP Test <no-reply@test.local>';
