import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { user, students, professionalStudents } from '@/db/schema';
import { eq } from "drizzle-orm";
import Link from 'next/link'

type ProfessionalProfile = {
    id: string;
    name: string;
    email: string;
    approved: boolean;
};

async function getAssignedStudents(professionalId: string) {
    return await getDb()
        .select({
            studentId: students.id,
            name: user.name,
            email: user.email,
        })
        .from(professionalStudents)
        .innerJoin(students, eq(professionalStudents.studentId, students.id))
        .innerJoin(user, eq(students.userId, user.id))
        .where(eq(professionalStudents.professionalId, professionalId));
}

function StudentList({ students }: { students: Awaited<ReturnType<typeof getAssignedStudents>> }) {
    if (students.length === 0) {
        return (
            <div className="rounded-md border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                No students have been assigned to you yet.
            </div>
        );
    }

    return (
        <ul className="divide-y divide-border rounded-md border border-border bg-card">
            {students.map((student, index) => (
                <li
                    key={student.studentId}
                    className="flex items-center justify-between p-3 text-sm text-foreground"
                >
                    <span className="font-medium">
                        {index + 1}. {student.name}
                    </span>
                    <span className="text-xs text-muted-foreground">{student.email}</span>
                </li>
            ))}
        </ul>
    );
}

export async function ProfessionalDashboard({ professional }: { professional: ProfessionalProfile }) {
    if (!professional.approved) {
        return (
            <div className="mx-auto mt-10 max-w-md rounded-xl border border-warning/50 bg-warning/10 p-8 text-center">
                <h2 className="text-lg font-semibold text-foreground">
                    Registration awaiting approval
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                    An administrator must review your professional registration
                    before you can access student workouts.
                </p>
            </div>
        );
    }

    const assignedStudents = await getAssignedStudents(professional.id);

    return (
        <div className="space-y-6 p-6">
            <header>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    Hello Professional {professional.name}!
                </h1>
                <p className="text-sm text-muted-foreground">
                    Here is your active student roster.
                </p>
            </header>

            <section className="space-y-3">
                <h2 className="text-lg font-semibold text-foreground">
                    Estudantes ({assignedStudents.length})
                </h2>

                <StudentList students={assignedStudents} />
            </section>
            <section>
                <h2 className="text-lg font-semibold text-foreground">Would You like to register a workout?</h2>
                <Button
                    nativeButton={false}
                    render={<Link href='/register-workout' prefetch={false} />}
                >
                    Register Workout
                </Button>
            </section>
        </div>
    );
}
