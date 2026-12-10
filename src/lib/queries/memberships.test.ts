import test from 'node:test';
import assert from 'node:assert/strict';

import {
  closeTestDatabase,
  hasTestDatabase,
  skipWithoutTestDatabase,
  truncateAllTables,
} from '@/testing/db';
import {
  createTestMembership,
  createTestPlan,
  createTestStudent,
  isoDate,
} from '@/testing/fixtures';
import { getMembershipPlanId, getMembershipUser } from './memberships';

test.beforeEach(async () => {
  if (!hasTestDatabase) return;
  await truncateAllTables();
});

test.after(async () => {
  if (!hasTestDatabase) return;
  await closeTestDatabase();
});

test(
  'getMembershipPlanId resolves the plan of a live membership',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user, student } = await createTestStudent();
    const plan = await createTestPlan();
    await createTestMembership({ studentId: student.id, planId: plan.id });

    assert.equal(await getMembershipPlanId(user.id), plan.id);
  },
);

test(
  'getMembershipPlanId returns null for an unknown user or student without memberships',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user } = await createTestStudent();
    await createTestPlan();

    assert.equal(await getMembershipPlanId(user.id), null);
    assert.equal(await getMembershipPlanId('no-such-user'), null);
  },
);

test(
  'getMembershipPlanId ignores canceled memberships so the student can re-subscribe',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user, student } = await createTestStudent();
    const plan = await createTestPlan();
    await createTestMembership({
      studentId: student.id,
      planId: plan.id,
      status: 'canceled',
    });

    assert.equal(await getMembershipPlanId(user.id), null);
  },
);

test(
  'getMembershipUser returns the live membership',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user, student } = await createTestStudent();
    const plan = await createTestPlan();
    const membership = await createTestMembership({
      studentId: student.id,
      planId: plan.id,
      status: 'active',
    });

    assert.equal((await getMembershipUser(user.id))?.id, membership.id);
  },
);

test(
  'getMembershipUser falls back to the most recent membership when none is live',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user, student } = await createTestStudent();
    const plan = await createTestPlan();

    const older = await createTestMembership({
      studentId: student.id,
      planId: plan.id,
      status: 'canceled',
      startDate: isoDate(-60),
      endDate: isoDate(-30),
    });
    const newer = await createTestMembership({
      studentId: student.id,
      planId: plan.id,
      status: 'canceled',
      startDate: isoDate(-10),
      endDate: isoDate(0),
    });

    const result = await getMembershipUser(user.id);
    assert.equal(result?.id, newer.id);
    assert.notEqual(result?.id, older.id);
  },
);
