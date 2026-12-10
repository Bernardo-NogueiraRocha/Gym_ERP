import { randomUUID } from 'node:crypto';

import * as schema from '@/db/schema';
import { getTestDb } from './db';

/**
 * Builders for integration-test fixtures. Every builder generates unique
 * natural keys (emails, CPFs) and sensible defaults, so tests only spell out
 * what they are actually asserting on.
 */

type UserValues = Partial<typeof schema.user.$inferInsert>;
type StudentValues = Partial<typeof schema.students.$inferInsert>;
type ProfessionalValues = Partial<typeof schema.professionals.$inferInsert>;
type PlanValues = Partial<typeof schema.plans.$inferInsert>;
type MembershipValues = Partial<typeof schema.memberships.$inferInsert>;
type WorkoutValues = Partial<typeof schema.workouts.$inferInsert>;

function now(): Date {
  return new Date();
}

function uniqueEmail(): string {
  return `${randomUUID()}@test.local`;
}

function randomCpf(): string {
  return randomUUID().replaceAll('-', '').slice(0, 11);
}

/** Date string (YYYY-MM-DD) offset by `days` from today, UTC-based like the queries. */
export function isoDate(days = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function createTestUser(values: UserValues = {}) {
  const [row] = await getTestDb()
    .insert(schema.user)
    .values({
      id: randomUUID(),
      name: 'Test User',
      email: uniqueEmail(),
      emailVerified: true,
      role: 'student',
      createdAt: now(),
      updatedAt: now(),
      ...values,
    })
    .returning();

  return row;
}

export async function createTestStudent(
  values: { user?: UserValues; student?: StudentValues } = {},
) {
  const userRow = await createTestUser(values.user);
  const [studentRow] = await getTestDb()
    .insert(schema.students)
    .values({
      userId: userRow.id,
      cpf: randomCpf(),
      status: 'active',
      ...values.student,
    })
    .returning();

  return { user: userRow, student: studentRow };
}

export async function createTestProfessional(
  values: { user?: UserValues; professional?: ProfessionalValues } = {},
) {
  const userRow = await createTestUser({
    role: 'professional',
    ...values.user,
  });
  const [professionalRow] = await getTestDb()
    .insert(schema.professionals)
    .values({
      userId: userRow.id,
      approved: true,
      ...values.professional,
    })
    .returning();

  return { user: userRow, professional: professionalRow };
}

export async function createTestPlan(values: PlanValues = {}) {
  const [row] = await getTestDb()
    .insert(schema.plans)
    .values({
      name: 'Test Plan',
      billingCycle: 'mensal',
      basePrice: '99.90',
      ...values,
    })
    .returning();

  return row;
}

export async function createTestMembership(
  values: { studentId: string; planId: string } & MembershipValues,
) {
  const [row] = await getTestDb()
    .insert(schema.memberships)
    .values({
      startDate: isoDate(0),
      endDate: isoDate(30),
      status: 'active',
      appliedDiscount: '0.00',
      ...values,
    })
    .returning();

  return row;
}

export async function createTestAssignment(
  values: { professionalId: string; studentId: string },
) {
  const [row] = await getTestDb()
    .insert(schema.professionalStudents)
    .values(values)
    .returning();

  return row;
}

export async function createTestWorkout(
  values: { studentId: string } & WorkoutValues,
) {
  const [row] = await getTestDb()
    .insert(schema.workouts)
    .values({
      title: 'Test Workout',
      startDate: isoDate(0),
      ...values,
    })
    .returning();

  return row;
}

export async function createTestExercise(values: { name?: string } = {}) {
  const [row] = await getTestDb()
    .insert(schema.exercises)
    .values({ name: values.name ?? `Exercise ${randomUUID().slice(0, 8)}` })
    .returning();

  return row;
}

export async function createTestMuscle(
  values: { name?: string; slug?: string; bodyGroup?: string } = {},
) {
  const [row] = await getTestDb()
    .insert(schema.muscles)
    .values({
      name: values.name ?? 'Pectoralis Major',
      slug: values.slug ?? `muscle-${randomUUID().slice(0, 8)}`,
      bodyGroup: values.bodyGroup ?? 'Upper Body',
    })
    .returning();

  return row;
}

export async function createTestExerciseMuscle(
  values: { exerciseId: string; muscleId: string; stimulusStrength: number },
) {
  const [row] = await getTestDb()
    .insert(schema.exerciseMuscles)
    .values(values)
    .returning();

  return row;
}

export async function createTestWorkoutItem(
  values: {
    workoutId: string;
    exerciseId: string;
    position?: number;
    sets?: number;
    reps?: number;
    restSeconds?: number;
  },
) {
  const [row] = await getTestDb()
    .insert(schema.workoutItems)
    .values({
      sets: 3,
      reps: 10,
      ...values,
    })
    .returning();

  return row;
}
