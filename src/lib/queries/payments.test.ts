import test from 'node:test';
import assert from 'node:assert/strict';

import {
  closeTestDatabase,
  getTestDb,
  hasTestDatabase,
  skipWithoutTestDatabase,
  truncateAllTables,
} from '@/testing/db';
import {
  createTestMembership,
  createTestPlan,
  createTestStudent,
} from '@/testing/fixtures';
import * as schema from '@/db/schema';
import { getPaymentsByUserId } from './payments';

test.beforeEach(async () => {
  if (!hasTestDatabase) return;
  await truncateAllTables();
});

test.after(async () => {
  if (!hasTestDatabase) return;
  await closeTestDatabase();
});

async function createPayment(
  membershipId: string,
  values: Partial<typeof schema.payments.$inferInsert> = {},
) {
  const [row] = await getTestDb()
    .insert(schema.payments)
    .values({
      membershipId,
      amount: '99.90',
      dueDate: '2026-01-10',
      status: 'pending',
      ...values,
    })
    .returning();

  return row;
}

test(
  'getPaymentsByUserId returns only the user payments ordered by due date',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user, student } = await createTestStudent();
    const other = await createTestStudent();
    const plan = await createTestPlan();

    const ownMembership = await createTestMembership({
      studentId: student.id,
      planId: plan.id,
    });
    const otherMembership = await createTestMembership({
      studentId: other.student.id,
      planId: plan.id,
    });

    const late = await createPayment(ownMembership.id, {
      dueDate: '2026-03-01',
    });
    const early = await createPayment(ownMembership.id, {
      dueDate: '2026-01-10',
    });
    await createPayment(otherMembership.id, { dueDate: '2026-01-05' });

    const result = await getPaymentsByUserId(user.id);

    assert.equal(result.length, 2);
    assert.deepEqual(
      result.map((payment) => payment.id),
      [early.id, late.id],
    );
  },
);

test(
  'getPaymentsByUserId returns an empty list for a user without payments',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user } = await createTestStudent();

    assert.deepEqual(await getPaymentsByUserId(user.id), []);
  },
);
