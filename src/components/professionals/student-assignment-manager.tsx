'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { assignStudentAction } from '@/app/actions/student-assignments';
import { Button } from '@/components/ui/button';

type UnassignedStudent = {
  id: string;
  name: string;
  email: string;
};

type AvailableProfessional = {
  id: string;
  name: string;
  email: string;
  specialty: string | null;
  studentCount: number;
};

export function StudentAssignmentManager({
  students,
  professionals,
}: {
  students: UnassignedStudent[];
  professionals: AvailableProfessional[];
}) {
  const router = useRouter();
  const [selectedByStudent, setSelectedByStudent] = useState<Record<string, string>>({});
  const [errorsByStudent, setErrorsByStudent] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  function assignStudent(studentId: string) {
    const professionalId = selectedByStudent[studentId];
    if (!professionalId) {
      setErrorsByStudent((current) => ({ ...current, [studentId]: 'Choose a professional first.' }));
      return;
    }

    setErrorsByStudent((current) => ({ ...current, [studentId]: '' }));
    startTransition(async () => {
      const result = await assignStudentAction({ studentId, professionalId });

      if (!result.success) {
        setErrorsByStudent((current) => ({ ...current, [studentId]: result.error }));
        return;
      }

      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      <section className="space-y-4" aria-labelledby="unassigned-students-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="unassigned-students-heading" className="text-xl font-semibold">
            Unassigned students
          </h2>
          <span className="text-sm text-muted-foreground">
            {students.length} active {students.length === 1 ? 'student' : 'students'}
          </span>
        </div>

        {students.length === 0 ? (
          <p className="rounded-xl border border-border bg-muted/40 p-6 text-sm text-muted-foreground">
            There are no active unassigned students.
          </p>
        ) : professionals.length === 0 ? (
          <p className="rounded-xl border border-border bg-muted/40 p-6 text-sm text-muted-foreground">
            There are no approved professionals available. Approve a professional before assigning students.
          </p>
        ) : (
          <ul className="space-y-3">
            {students.map((student) => (
              <li
                key={student.id}
                className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <h3 className="truncate font-semibold">{student.name}</h3>
                  <p className="truncate text-sm text-muted-foreground">{student.email}</p>
                </div>

                <div className="flex w-full flex-col gap-2 sm:max-w-xl sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <label className="sr-only" htmlFor={`professional-${student.id}`}>
                      Assign {student.name} to a professional
                    </label>
                    <select
                      id={`professional-${student.id}`}
                      value={selectedByStudent[student.id] ?? ''}
                      onChange={(event) => {
                        setSelectedByStudent((current) => ({
                          ...current,
                          [student.id]: event.target.value,
                        }));
                        setErrorsByStudent((current) => ({ ...current, [student.id]: '' }));
                      }}
                      disabled={isPending}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    >
                      <option value="">Select a professional</option>
                      {professionals.map((professional) => (
                        <option key={professional.id} value={professional.id}>
                          {professional.name} · {professional.studentCount}{' '}
                          {professional.studentCount === 1 ? 'student' : 'students'}
                        </option>
                      ))}
                    </select>
                    {errorsByStudent[student.id] && (
                      <p role="alert" className="mt-1 text-xs text-destructive">
                        {errorsByStudent[student.id]}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    onClick={() => assignStudent(student.id)}
                    disabled={isPending}
                    className="sm:shrink-0"
                  >
                    {isPending ? 'Assigning…' : 'Assign'}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="available-professionals-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="available-professionals-heading" className="text-xl font-semibold">
            Approved professionals
          </h2>
          <span className="text-sm text-muted-foreground">
            {professionals.length} available
          </span>
        </div>

        {professionals.length === 0 ? (
          <p className="rounded-xl border border-border bg-muted/40 p-6 text-sm text-muted-foreground">
            No approved professionals are available yet.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {professionals.map((professional) => (
              <li key={professional.id} className="rounded-xl border border-border bg-card p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3 className="truncate font-semibold">{professional.name}</h3>
                    <p className="truncate text-sm text-muted-foreground">{professional.email}</p>
                    {professional.specialty && (
                      <p className="text-sm text-muted-foreground">{professional.specialty}</p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                    {professional.studentCount}{' '}
                    {professional.studentCount === 1 ? 'student' : 'students'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
