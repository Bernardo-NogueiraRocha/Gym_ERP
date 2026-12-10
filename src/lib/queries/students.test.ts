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
  createTestAssignment,
  createTestExercise,
  createTestExerciseMuscle,
  createTestMuscle,
  createTestProfessional,
  createTestStudent,
  createTestWorkout,
  createTestWorkoutItem,
  isoDate,
} from '@/testing/fixtures';
import * as schema from '@/db/schema';
import {
  getAssignedStudentList,
  getCurrentWorkoutsWithItems,
  getStudentData,
  getStudentList,
  getWorkoutSessions,
} from './students';

test.beforeEach(async () => {
  if (!hasTestDatabase) return;
  await truncateAllTables();
});

test.after(async () => {
  if (!hasTestDatabase) return;
  await closeTestDatabase();
});

test(
  'getStudentData resolves the student profile of an auth user',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { user, student } = await createTestStudent();

    const result = await getStudentData(user.id);
    assert.equal(result?.studentId, student.id);
    assert.equal(await getStudentData('no-such-user'), null);
  },
);

test(
  'getStudentList lists every student with their user name',
  { skip: skipWithoutTestDatabase },
  async () => {
    await createTestStudent({ user: { name: 'Alice' } });
    await createTestStudent({ user: { name: 'Bob' } });

    const result = await getStudentList();
    assert.deepEqual(
      result.map((row) => row.name).sort(),
      ['Alice', 'Bob'],
    );
  },
);

test(
  'getAssignedStudentList only returns students assigned to that professional',
  { skip: skipWithoutTestDatabase },
  async () => {
    const mine = await createTestStudent({ user: { name: 'Mine' } });
    const someoneElses = await createTestStudent({
      user: { name: 'Someone Elses' },
    });
    const me = await createTestProfessional();
    const other = await createTestProfessional();

    await createTestAssignment({
      professionalId: me.professional.id,
      studentId: mine.student.id,
    });
    await createTestAssignment({
      professionalId: other.professional.id,
      studentId: someoneElses.student.id,
    });

    const result = await getAssignedStudentList(me.professional.id);
    // Only the assigned student is visible: neither the unassigned student nor
    // one assigned to a different professional leaks into the list.
    assert.deepEqual(
      result.map((row) => row.student_id),
      [mine.student.id],
    );
    assert.equal(
      (await getAssignedStudentList(other.professional.id)).length,
      1,
    );
  },
);

test(
  'getCurrentWorkoutsWithItems returns nested items and muscles for active workouts',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();
    const active = await createTestWorkout({
      studentId: student.id,
      startDate: isoDate(-7),
      endDate: null,
    });
    const exercise = await createTestExercise({ name: 'Squat' });
    const muscle = await createTestMuscle({ name: 'Quadriceps', slug: 'quadriceps' });
    await createTestExerciseMuscle({
      exerciseId: exercise.id,
      muscleId: muscle.id,
      stimulusStrength: 1,
    });
    await createTestWorkoutItem({
      workoutId: active.id,
      exerciseId: exercise.id,
      position: 0,
      sets: 4,
      reps: 8,
    });

    const result = await getCurrentWorkoutsWithItems(student.id);
    assert.equal(result.length, 1);
    assert.equal(result[0].id, active.id);
    assert.equal(result[0].items.length, 1);
    assert.equal(result[0].items[0].exercise_name, 'Squat');
    assert.deepEqual(result[0].items[0].muscles, [
      { name: 'Quadriceps', stimulusStrength: 1 },
    ]);
  },
);

test(
  'getCurrentWorkoutsWithItems filters workouts outside their date window',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();

    await createTestWorkout({
      studentId: student.id,
      startDate: isoDate(-30),
      endDate: isoDate(-10), // ended
    });
    await createTestWorkout({
      studentId: student.id,
      startDate: isoDate(3), // starts in the future
    });

    const result = await getCurrentWorkoutsWithItems(student.id);
    assert.deepEqual(result, []);
  },
);

test(
  'getWorkoutSessions groups sets per exercise and computes total volume, newest first',
  { skip: skipWithoutTestDatabase },
  async () => {
    const { student } = await createTestStudent();
    const workout = await createTestWorkout({ studentId: student.id });
    const squat = await createTestExercise({ name: 'Squat' });
    const bench = await createTestExercise({ name: 'Bench Press' });

    const newer = await insertSession({
      studentId: student.id,
      workoutId: workout.id,
      startedAt: isoDate(0),
      sets: [
        { exerciseId: squat.id, setNumber: 1, targetReps: 10, actualReps: 10, actualWeight: '100.00' },
        { exerciseId: squat.id, setNumber: 2, targetReps: 10, actualReps: 8, actualWeight: '100.00' },
      ],
    });
    const older = await insertSession({
      studentId: student.id,
      workoutId: workout.id,
      startedAt: isoDate(-3),
      sets: [
        { exerciseId: bench.id, setNumber: 1, targetReps: 12, actualReps: 12, actualWeight: '50.00' },
      ],
    });

    const result = await getWorkoutSessions(student.id);
    assert.equal(result.length, 2);
    assert.equal(result[0].id, newer.id, 'newest session first');
    assert.equal(result[1].id, older.id);

    assert.equal(result[0].exercises.length, 1);
    assert.equal(result[0].exercises[0].name, 'Squat');
    assert.deepEqual(result[0].exercises[0].sets, [
      { reps: 10, weight: 100 },
      { reps: 8, weight: 100 },
    ]);
    assert.equal(result[0].totalVolume, 10 * 100 + 8 * 100);

    assert.equal(result[1].exercises[0].name, 'Bench Press');
    assert.equal(result[1].totalVolume, 12 * 50);
  },
);

async function insertSession(values: {
  studentId: string;
  workoutId: string;
  startedAt: string;
  sets: {
    exerciseId: string;
    setNumber: number;
    targetReps: number;
    actualReps: number;
    actualWeight: string;
  }[];
}) {
  const [session] = await getTestDb()
    .insert(schema.workoutSessions)
    .values({
      studentId: values.studentId,
      workoutId: values.workoutId,
      startedAt: new Date(`${values.startedAt}T10:00:00Z`),
    })
    .returning();

  for (const set of values.sets) {
    await getTestDb().insert(schema.workoutSessionSets).values({
      sessionId: session.id,
      ...set,
    });
  }

  return session;
}
