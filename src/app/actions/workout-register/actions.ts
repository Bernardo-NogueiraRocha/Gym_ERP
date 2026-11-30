'use server';

import { getDb } from "@/db";
import { exercises, professionalStudents, professionals, students, workoutItems, workouts } from "@/db/schema";
import { getSession } from "@/lib/auth-server";
import { getWorkoutCreationAuthorizationError } from "@/lib/authorization/workouts";
import { and, eq, inArray } from "drizzle-orm";

type CreateWorkoutInput = {
    studentId: string;
    title: string;
    startDate: string;
    endDate: string | null;
    items: { exerciseId: string; sets: number; reps: number; restSeconds: number }[];
};

export async function createWorkoutAction(input: CreateWorkoutInput) {
    const session = await getSession();
    if (!session) {
        const authorizationError = getWorkoutCreationAuthorizationError({
            authenticated: false,
            approvedProfessional: false,
            assignedToStudent: null,
        });
        throw new Error(authorizationError ?? "Unauthorized.");
    }

    const db = getDb();
    const [professional] = await db
        .select({ id: professionals.id })
        .from(professionals)
        .where(and(eq(professionals.userId, session.user.id), eq(professionals.approved, true)))
        .limit(1);

    if (!professional) {
        const professionalAuthorizationError = getWorkoutCreationAuthorizationError({
            authenticated: true,
            approvedProfessional: false,
            assignedToStudent: null,
        });
        throw new Error(professionalAuthorizationError ?? "An approved professional account is required.");
    }

    if (!input.studentId || !input.title.trim() || input.title.length > 50) {
        throw new Error("Provide a student and a workout title of up to 50 characters.");
    }

    if (!input.startDate || (input.endDate && input.endDate < input.startDate)) {
        throw new Error("The workout dates are invalid.");
    }
    
    if (input.items.length === 0 || input.items.some((item) =>
        !Number.isInteger(item.sets) || item.sets < 1 ||
        !Number.isInteger(item.reps) || item.reps < 1 ||
        !Number.isInteger(item.restSeconds) || item.restSeconds < 0
    )) {
        throw new Error("Add exercises with valid sets, reps, and rest values.");
    }

    const [student] = await db.select({ id: students.id }).from(students)
        .where(eq(students.id, input.studentId)).limit(1);
    if (!student) throw new Error("The selected student was not found.");

    // Professionals may only prescribe for students assigned to them.
    const [assignment] = await db
        .select({ studentId: professionalStudents.studentId })
        .from(professionalStudents)
        .where(and(
            eq(professionalStudents.professionalId, professional.id),
            eq(professionalStudents.studentId, input.studentId),
        ))
        .limit(1);

    const assignmentAuthorizationError = getWorkoutCreationAuthorizationError({
        authenticated: true,
        approvedProfessional: true,
        assignedToStudent: Boolean(assignment),
    });
    if (assignmentAuthorizationError) throw new Error(assignmentAuthorizationError);

    const exerciseIds = [...new Set(input.items.map((item) => item.exerciseId))];

    const availableExercises = await db.select({ id: exercises.id }).from(exercises)
        .where(inArray(exercises.id, exerciseIds));
    
    if (availableExercises.length !== exerciseIds.length) {
        throw new Error("One or more selected exercises are no longer available.");
    }

    await db.transaction(async (tx) => {
        const [workout] = await tx.insert(workouts).values({
            studentId: input.studentId,
            prescribedByProfessionalId: professional.id,
            title: input.title.trim(),
            startDate: input.startDate,
            endDate: input.endDate,
        }).returning({ id: workouts.id });

        await tx.insert(workoutItems).values(input.items.map((item, position) => ({
            workoutId: workout.id,
            exerciseId: item.exerciseId,
            position,
            sets: item.sets,
            reps: item.reps,
            restSeconds: item.restSeconds,
        })));
    });
}
