import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

// Backfill env first, then point the app's `getDb()` at the disposable test
// database, and only then import the real application auth instance.
import '@/testing/env';
import {
  closeTestDatabase,
  getTestDb,
  hasTestDatabase,
  skipWithoutTestDatabase,
  truncateAllTables,
} from '@/testing/db';
import { auth } from '@/lib/auth';
import * as schema from '@/db/schema';
import { eq } from 'drizzle-orm';

test.beforeEach(async () => {
  if (!hasTestDatabase) return;
  await truncateAllTables();
});

test.after(async () => {
  if (!hasTestDatabase) return;
  await closeTestDatabase();
});

const TEST_PASSWORD = 'TestPassword123!';

async function signUpTestUser() {
  const email = `auth-${Date.now()}-${Math.random().toString(36).slice(2)}@test.local`;
  const result = await auth.api.signUpEmail({
    body: {
      email,
      password: TEST_PASSWORD,
      name: 'Auth Test User',
    },
  });

  assert.ok(result?.user, 'signUpEmail should return the created user');
  return { email, user: result.user };
}

/**
 * Better Auth session cookies are signed: `<token>.<base64(HMAC-SHA256(token,
 * secret))>`. Tests reproduce that format directly instead of going through
 * HTTP sign-in, keeping the cookie-based getSession test hermetic.
 */
function sessionCookieHeaders(token: string) {
  const secret = process.env.BETTER_AUTH_SECRET as string;
  const signature = createHmac('sha256', secret)
    .update(token)
    .digest('base64');
  const value = encodeURIComponent(`${token}.${signature}`);
  return new Headers({
    cookie: `better-auth.session_token=${value}`,
  });
}

test(
  'signing up a user persists the auth user and a hashed credential account',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user } = await signUpTestUser();

    const [userRow] = await getTestDb()
      .select()
      .from(schema.user)
      .where(eq(schema.user.id, user.id));
    assert.ok(userRow);
    assert.equal(userRow.emailVerified, false);
    assert.equal(userRow.role, 'student', 'default role is student');

    const accounts = await getTestDb()
      .select()
      .from(schema.account)
      .where(eq(schema.account.userId, user.id));
    assert.equal(accounts.length, 1);
    assert.equal(accounts[0].providerId, 'credential');
    // The password must be stored hashed, never in plaintext.
    assert.ok(accounts[0].password);
    assert.notEqual(accounts[0].password, TEST_PASSWORD);
  },
);

test(
  'signing up with an already used email fails',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { email } = await signUpTestUser();

    await assert.rejects(
      auth.api.signUpEmail({
        body: {
          email,
          password: TEST_PASSWORD,
          name: 'Duplicate',
        },
      }),
      (error: { status?: number | string }) => {
        assert.equal(error.status, 'UNPROCESSABLE_ENTITY');
        return true;
      },
    );
  },
);

test(
  'signing in with valid credentials creates a session row',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { email, user } = await signUpTestUser();

    const signIn = await auth.api.signInEmail({
      body: { email, password: TEST_PASSWORD },
    });

    assert.equal(signIn.user.id, user.id);
    assert.ok(signIn.token);

    // Sign-up already creates a session (auto-login); the sign-in must add
    // one more whose token is the one just issued.
    const sessions = await getTestDb()
      .select()
      .from(schema.session)
      .where(eq(schema.session.userId, user.id));
    assert.equal(sessions.length, 2);
    assert.ok(sessions.some((row) => row.token === signIn.token));
  },
);

test(
  'signing in with wrong credentials fails and creates no session',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { email, user } = await signUpTestUser();

    await assert.rejects(
      auth.api.signInEmail({
        body: { email, password: 'WrongPassword123!' },
      }),
      (error: { status?: number | string }) => {
        assert.equal(error.status, 'UNAUTHORIZED');
        return true;
      },
    );

    // Only the session created by sign-up exists; the failed sign-in added none.
    const sessions = await getTestDb()
      .select()
      .from(schema.session)
      .where(eq(schema.session.userId, user.id));
    assert.equal(sessions.length, 1);
  },
);

test(
  'getSession resolves a valid session cookie and rejects an expired session',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { email, user } = await signUpTestUser();
    const signIn = await auth.api.signInEmail({
      body: { email, password: TEST_PASSWORD },
    });

    const resolved = await auth.api.getSession({
      headers: sessionCookieHeaders(signIn.token),
    });
    assert.equal(resolved?.user.id, user.id);

    // Force the session to be expired, then verify it is no longer valid.
    await getTestDb()
      .update(schema.session)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.session.token, signIn.token));

    const expired = await auth.api.getSession({
      headers: sessionCookieHeaders(signIn.token),
    });
    assert.equal(expired, null);
  },
);

test(
  'deleting a user cascades to their sessions and accounts',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { email, user } = await signUpTestUser();
    await auth.api.signInEmail({
      body: { email, password: TEST_PASSWORD },
    });

    await getTestDb().delete(schema.user).where(eq(schema.user.id, user.id));

    assert.equal(
      (await getTestDb().select().from(schema.session)).length,
      0,
    );
    assert.equal(
      (await getTestDb().select().from(schema.account)).length,
      0,
    );
  },
);
