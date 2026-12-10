import test from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';

import {
  closeTestDatabase,
  getTestClient,
  getTestDb,
  hasTestDatabase,
  rejectsWithPgCode,
  skipWithoutTestDatabase,
  truncateAllTables,
} from '@/testing/db';
import {
  createTestExercise,
  createTestMembership,
  createTestPlan,
  createTestProfessional,
  createTestStudent,
  createTestWorkout,
  createTestWorkoutItem,
} from '@/testing/fixtures';
import * as schema from '@/db/schema';

// Postgres SQLSTATE codes used by the assertions below.
const UNIQUE_VIOLATION = '23505';
const FK_VIOLATION = '23503';
const INVALID_ENUM_VALUE = '22P02';

test.beforeEach(async () => {
  if (!hasTestDatabase) return;
  await truncateAllTables();
});

test.after(async () => {
  if (!hasTestDatabase) return;
  await closeTestDatabase();
});

test(
  'a student holds at most one pending or active membership',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();
    const plan = await createTestPlan();

    await createTestMembership({ studentId: student.id, planId: plan.id });

    await rejectsWithPgCode(
      createTestMembership({ studentId: student.id, planId: plan.id }),
      UNIQUE_VIOLATION,
    );
  },
);

test(
  'canceled memberships do not count towards the live-membership limit',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();
    const plan = await createTestPlan();

    await createTestMembership({ studentId: student.id, planId: plan.id });
    // Must not reject: the student can hold a canceled membership while a new
    // one is pending/active, which is what allows re-subscribing.
    await createTestMembership({
      studentId: student.id,
      planId: plan.id,
      status: 'canceled',
    });

    const rows = await getTestDb().select().from(schema.memberships);
    assert.equal(rows.length, 2);
  },
);

test(
  'deleting a student cascades to memberships and workouts',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user, student } = await createTestStudent();
    const plan = await createTestPlan();
    await createTestMembership({ studentId: student.id, planId: plan.id });
    await createTestWorkout({ studentId: student.id });

    await getTestDb()
      .delete(schema.students)
      .where(eq(schema.students.id, student.id));

    assert.equal(
      (await getTestDb().select().from(schema.memberships)).length,
      0,
    );
    assert.equal((await getTestDb().select().from(schema.workouts)).length, 0);
    // The auth user row itself survives: the cascade runs student -> auth data.
    assert.equal((await getTestDb().select().from(schema.user)).length, 1);
    assert.equal(user.id, (
      await getTestDb().select().from(schema.user)
    )[0].id);
  },
);

test(
  'deleting a user cascades to their student profile',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user } = await createTestStudent();

    await getTestDb().delete(schema.user).where(eq(schema.user.id, user.id));

    assert.equal((await getTestDb().select().from(schema.students)).length, 0);
  },
);

test(
  'deleting a plan referenced by a membership is restricted',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();
    const plan = await createTestPlan();
    await createTestMembership({ studentId: student.id, planId: plan.id });

    await rejectsWithPgCode(
      getTestDb().delete(schema.plans).where(eq(schema.plans.id, plan.id)),
      FK_VIOLATION,
    );
  },
);

test(
  'deleting a membership referenced by a payment is restricted',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();
    const plan = await createTestPlan();
    const membership = await createTestMembership({
      studentId: student.id,
      planId: plan.id,
    });

    await getTestDb().insert(schema.payments).values({
      membershipId: membership.id,
      amount: '99.90',
      dueDate: '2026-01-10',
      status: 'pending',
    });

    await rejectsWithPgCode(
      getTestDb()
        .delete(schema.memberships)
        .where(eq(schema.memberships.id, membership.id)),
      FK_VIOLATION,
    );
  },
);

test(
  'membership status rejects values outside the enum',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();
    const plan = await createTestPlan();

    const client = getTestClient();
    await rejectsWithPgCode(
      client.unsafe(
        `INSERT INTO memberships (student_id, plan_id, start_date, end_date, status)
         VALUES ($1, $2, '2026-01-01', '2026-02-01', 'not-a-status')`,
        [student.id, plan.id],
      ),
      INVALID_ENUM_VALUE,
    );
  },
);

test(
  'student CPFs are unique',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();

    await rejectsWithPgCode(
      createTestStudent({
        student: { cpf: student.cpf },
      }),
      UNIQUE_VIOLATION,
    );
  },
);

test(
  'a student cannot be assigned to the same professional twice',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();
    const { professional } = await createTestProfessional();

    const { professionalStudents } = schema;
    await getTestDb()
      .insert(professionalStudents)
      .values({ professionalId: professional.id, studentId: student.id });

    await rejectsWithPgCode(
      getTestDb()
        .insert(professionalStudents)
        .values({ professionalId: professional.id, studentId: student.id }),
      UNIQUE_VIOLATION,
    );
  },
);

test(
  'deleting a professional nulls out workouts they prescribed',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { professional } = await createTestProfessional();
    const { student } = await createTestStudent();
    const workout = await createTestWorkout({
      studentId: student.id,
      prescribedByProfessionalId: professional.id,
    });

    await getTestDb()
      .delete(schema.professionals)
      .where(eq(schema.professionals.id, professional.id));

    const [row] = await getTestDb()
      .select()
      .from(schema.workouts)
      .where(eq(schema.workouts.id, workout.id));
    assert.equal(row.prescribedByProfessionalId, null);
  },
);

test(
  'deleting a workout cascades to its items but restricts exercise deletion',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();
    const workout = await createTestWorkout({ studentId: student.id });
    const exercise = await createTestExercise();
    await createTestWorkoutItem({
      workoutId: workout.id,
      exerciseId: exercise.id,
      sets: 3,
      reps: 12,
    });

    // Exercise referenced by a workout item cannot be deleted...
    await rejectsWithPgCode(
      getTestDb()
        .delete(schema.exercises)
        .where(eq(schema.exercises.id, exercise.id)),
      FK_VIOLATION,
    );

    // ...but removing the workout removes its items and frees the exercise.
    await getTestDb()
      .delete(schema.workouts)
      .where(eq(schema.workouts.id, workout.id));
    assert.equal(
      (await getTestDb().select().from(schema.workoutItems)).length,
      0,
    );
    await getTestDb()
      .delete(schema.exercises)
      .where(eq(schema.exercises.id, exercise.id));
    assert.equal(
      (await getTestDb().select().from(schema.exercises)).length,
      0,
    );
  },
);
