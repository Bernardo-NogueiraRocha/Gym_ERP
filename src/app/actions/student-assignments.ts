'use server';

import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getDb } from '@/db';
import { professionalStudents, professionals, students, user } from '@/db/schema';
import { getSession } from '@/lib/auth-server';
import { getStudentAssignmentAuthorizationError } from '@/lib/authorization/student-assignments';

const assignmentSchema = z.object({
  studentId: z.string().uuid(),
  professionalId: z.string().uuid(),
});

export type AssignStudentResult =
  | { success: true }
  | { success: false; error: string };

export async function assignStudentAction(input: {
  studentId: string;
  professionalId: string;
}): Promise<AssignStudentResult> {
  const session = await getSession().catch(() => null);

  if (!session?.user?.id) {
    return { success: false, error: 'You must be signed in as an administrator.' };
  }

  const parsed = assignmentSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: 'Select a valid student and professional.' };
  }

  const db = getDb();

  try {
    const [admin] = await db
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, session.user.id))
      .limit(1);

    const isAdministrator = admin?.role === 'admin';
    if (!isAdministrator) {
      const authorizationError = getStudentAssignmentAuthorizationError({
        administrator: isAdministrator,
        studentActive: false,
        professionalApproved: false,
        studentAlreadyAssigned: false,
      });
      return { success: false, error: authorizationError ?? 'Administrator access is required.' };
    }

    const result = await db.transaction(async (tx) => {
      // Lock the student row so concurrent admin requests cannot assign the
      // same currently-unassigned student to different professionals.
      const [student] = await tx
        .select({ id: students.id, status: students.status })
        .from(students)
        .where(eq(students.id, parsed.data.studentId))
        .for('update')
        .limit(1);

      const [professional] = await tx
        .select({ id: professionals.id })
        .from(professionals)
        .innerJoin(user, eq(user.id, professionals.userId))
        .where(
          and(
            eq(professionals.id, parsed.data.professionalId),
            eq(professionals.approved, true),
            eq(user.role, 'professional'),
          ),
        )
        .limit(1);

      const [existingAssignment] = student
        ? await tx
            .select({ studentId: professionalStudents.studentId })
            .from(professionalStudents)
            .where(eq(professionalStudents.studentId, student.id))
            .limit(1)
        : [];

      const authorizationError = getStudentAssignmentAuthorizationError({
        administrator: true,
        studentActive: student?.status === 'active',
        professionalApproved: Boolean(professional),
        studentAlreadyAssigned: Boolean(existingAssignment),
      });

      if (authorizationError) {
        return { success: false as const, error: authorizationError };
      }

      // The authorization policy above requires both records to exist.
      if (!student || !professional) {
        return { success: false as const, error: 'Unable to assign this student.' };
      }

      await tx.insert(professionalStudents).values({
        studentId: student.id,
        professionalId: professional.id,
      });

      return { success: true as const };
    });

    if (!result.success) return result;

    revalidatePath('/assign-students');
    revalidatePath('/');
    return result;
  } catch {
    console.error('Failed to assign student to professional.');
    return {
      success: false,
      error: 'We could not assign this student. Please try again.',
    };
  }
}
