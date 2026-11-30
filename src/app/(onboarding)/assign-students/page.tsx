import type { Metadata } from 'next';
import { and, asc, count, eq, isNull } from 'drizzle-orm';

import { AccessDenied } from '@/components/access-denied';
import { StudentAssignmentManager } from '@/components/professionals/student-assignment-manager';
import { getDb } from '@/db';
import { professionalStudents, professionals, students, user } from '@/db/schema';
import { getSession } from '@/lib/auth-server';
import { getUserData } from '@/lib/queries/user';

export const metadata: Metadata = {
  title: 'Assign Students | GYM_ERP',
  description: 'Assign unassigned students to approved professionals.',
};

export const dynamic = 'force-dynamic';

export default async function AssignStudentsPage() {
  const session = await getSession().catch(() => null);

  if (!session?.user?.id) {
    return <AccessDenied message="You are not logged in, please login as admin to access." />;
  }

  const userData = await getUserData(session.user.id);

  if (userData?.role !== 'admin') {
    return <AccessDenied message="You are not an admin, so you don't have access to this page." />;
  }

  const db = getDb();
  const [unassignedStudents, availableProfessionals] = await Promise.all([
    db
      .select({
        id: students.id,
        name: user.name,
        email: user.email,
      })
      .from(students)
      .innerJoin(user, eq(user.id, students.userId))
      .leftJoin(professionalStudents, eq(professionalStudents.studentId, students.id))
      .where(and(eq(students.status, 'active'), isNull(professionalStudents.studentId)))
      .orderBy(asc(user.name)),
    db
      .select({
        id: professionals.id,
        name: user.name,
        email: user.email,
        specialty: professionals.specialty,
        studentCount: count(professionalStudents.studentId),
      })
      .from(professionals)
      .innerJoin(user, eq(user.id, professionals.userId))
      .leftJoin(professionalStudents, eq(professionalStudents.professionalId, professionals.id))
      .where(and(eq(professionals.approved, true), eq(user.role, 'professional')))
      .groupBy(professionals.id, user.name, user.email, professionals.specialty)
      .orderBy(asc(user.name)),
  ]);

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Administration
        </p>
        <h1 className="text-3xl font-bold tracking-tight">Assign students</h1>
        <p className="max-w-3xl text-muted-foreground">
          Match active students who do not have a professional with an approved professional.
          Assignments can only be made by an administrator.
        </p>
      </header>

      <StudentAssignmentManager
        students={unassignedStudents}
        professionals={availableProfessionals}
      />
    </main>
  );
}
