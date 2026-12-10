import test from 'node:test';
import assert from 'node:assert/strict';
import { and, eq } from 'drizzle-orm';

import {
  closeTestDatabase,
  getTestDb,
  hasTestDatabase,
  skipWithoutTestDatabase,
  truncateAllTables,
} from '@/testing/db';
import {
  createTestAssignment,
  createTestProfessional,
  createTestStudent,
} from '@/testing/fixtures';
import * as schema from '@/db/schema';
import { getWorkoutCreationAuthorizationError } from './workouts';

test.beforeEach(async () => {
  if (!hasTestDatabase) return;
  await truncateAllTables();
});

test.after(async () => {
  if (!hasTestDatabase) return;
  await closeTestDatabase();
});

/**
 * Resolves the workout-creation authorization inputs exactly like
 * `createWorkoutAction` does (approved-professional lookup by session user id,
 * then the professional_students assignment check) and returns the policy
 * verdict against real database state.
 */
async function resolveWorkoutCreationAuthorization(
  userId: string,
  studentId: string,
): Promise<string | null> {
  const db = getTestDb();

  const [professional] = await db
    .select({ id: schema.professionals.id })
    .from(schema.professionals)
    .where(
      and(
        eq(schema.professionals.userId, userId),
        eq(schema.professionals.approved, true),
      ),
    )
    .limit(1);

  if (!professional) {
    return getWorkoutCreationAuthorizationError({
      authenticated: true,
      approvedProfessional: false,
      assignedToStudent: null,
    });
  }

  const [assignment] = await db
    .select({ studentId: schema.professionalStudents.studentId })
    .from(schema.professionalStudents)
    .where(
      and(
        eq(schema.professionalStudents.professionalId, professional.id),
        eq(schema.professionalStudents.studentId, studentId),
      ),
    )
    .limit(1);

  return getWorkoutCreationAuthorizationError({
    authenticated: true,
    approvedProfessional: true,
    assignedToStudent: Boolean(assignment),
  });
}

test(
  'an approved professional may create workouts for an assigned student',
  { skip: skipWithoutTestDatabase },
  async () => {
    const me = await createTestProfessional({ professional: { approved: true } });
    const mine = await createTestStudent();
    await createTestAssignment({
      professionalId: me.professional.id,
      studentId: mine.student.id,
    });

    assert.equal(
      await resolveWorkoutCreationAuthorization(
        me.user.id,
        mine.student.id,
      ),
      null,
    );
  },
);

test(
  'an approved professional is denied for a student assigned to someone else',
  { skip: skipWithoutTestDatabase },
  async () => {
    const me = await createTestProfessional({ professional: { approved: true } });
    const other = await createTestProfessional({
      professional: { approved: true },
    });
    const theirs = await createTestStudent();
    await createTestAssignment({
      professionalId: other.professional.id,
      studentId: theirs.student.id,
    });

    assert.equal(
      await resolveWorkoutCreationAuthorization(me.user.id, theirs.student.id),
      'This student is not assigned to you.',
    );
  },
);

test(
  'an approved professional is denied for an unassigned student',
  { skip: skipWithoutTestDatabase },
  async () => {
    const me = await createTestProfessional({ professional: { approved: true } });
    const stranger = await createTestStudent();

    assert.equal(
      await resolveWorkoutCreationAuthorization(me.user.id, stranger.student.id),
      'This student is not assigned to you.',
    );
  },
);

test(
  'a user with an unapproved professional profile is denied',
  { skip: skipWithoutTestDatabase },
  async () => {
    // The action filters on approved = true, so an unapproved profile must be
    // indistinguishable from having no professional profile at all.
    const unapproved = await createTestProfessional({
      professional: { approved: false },
    });
    const student = await createTestStudent();
    await createTestAssignment({
      professionalId: unapproved.professional.id,
      studentId: student.student.id,
    });

    assert.equal(
      await resolveWorkoutCreationAuthorization(
        unapproved.user.id,
        student.student.id,
      ),
      'An approved professional account is required.',
    );
  },
);

test(
  'a user without any professional profile is denied even for their own student record',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user, student } = await createTestStudent();

    assert.equal(
      await resolveWorkoutCreationAuthorization(user.id, student.id),
      'An approved professional account is required.',
    );
  },
);
