import test from 'node:test';
import assert from 'node:assert/strict';

import {
  closeTestDatabase,
  hasTestDatabase,
  skipWithoutTestDatabase,
  truncateAllTables,
} from '@/testing/db';
import { createTestProfessional, createTestStudent } from '@/testing/fixtures';
import { getAdminDashboardData } from './admin';

test.beforeEach(async () => {
  if (!hasTestDatabase) return;
  await truncateAllTables();
});

test.after(async () => {
  if (!hasTestDatabase) return;
  await closeTestDatabase();
});

test(
  'getAdminDashboardData aggregates counts and the active-student histogram',
  { skip: skipWithoutTestDatabase },
  async () => {
    await createTestStudent({ student: { status: 'active' } });
    await createTestStudent({ student: { status: 'active' } });
    await createTestStudent({ student: { status: 'suspended' } });
    await createTestStudent({ student: { status: 'cancelled' } });
    await createTestProfessional();

    const data = await getAdminDashboardData();

    assert.equal(data.totalStudents, 4);
    assert.equal(data.activeStudents, 2);
    assert.equal(data.suspendedStudents, 1);
    assert.equal(data.cancelledStudents, 1);
    assert.equal(data.totalProfessionals, 1);
    assert.equal(
      data.histogram.reduce((total, day) => total + day.total, 0),
      2,
    );
    for (const day of data.histogram) {
      assert.match(day.date, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(typeof day.total, 'number');
    }
  },
);
