import { getDb } from "@/db";
import { workouts, workoutItems, exercises, students, user, exerciseMuscles, muscles, workoutSessions, workoutSessionSets, professionalStudents } from "@/db/schema";
import { and, gte, lte, eq, or, isNull, asc, desc } from "drizzle-orm";

// The dashboard displays recent history; bounding the query keeps it fast as a
// student's session count grows.
const MAX_RECENT_SESSIONS = 100;

export async function getStudentData(userId: string) {
    const [userData] = await getDb()
        .select({ studentId: students.id })
        .from(students)
        .where(eq(students.userId, userId))
        .limit(1);

    return userData ?? null;
}

export async function getStudentList() {
    const usersData = await getDb()
        .select({
            name: user.name,
            student_id: students.id
        })
        .from(students)
        .innerJoin(user, eq(students.userId,user.id))
    return usersData ?? null;
}

export async function getAssignedStudentList(professionalId: string) {
    return getDb()
        .select({
            name: user.name,
            student_id: students.id,
        })
        .from(professionalStudents)
        .innerJoin(students, eq(students.id, professionalStudents.studentId))
        .innerJoin(user, eq(students.userId, user.id))
        .where(eq(professionalStudents.professionalId, professionalId));
}

type WorkoutItemResult = {
    workoutId: string;
    id: string;
    exercise_name: string;
    reps: number;
    sets: number;
    restSeconds: number;
    muscles: { name: string; stimulusStrength: number }[];
};

type CurrentWorkoutResult = typeof workouts.$inferSelect & {
    items: WorkoutItemResult[];
};

export async function getCurrentWorkoutsWithItems(studentId: string) {
    const todayStr = new Date().toISOString().split("T")[0];

    // One round-trip fetches workouts, items, exercises and muscles together.
    // The left joins are fanned out by muscle, then grouped back in memory.
    const rows = await getDb()
        .select({
            workoutId: workouts.id,
            studentId: workouts.studentId,
            prescribedByProfessionalId: workouts.prescribedByProfessionalId,
            title: workouts.title,
            startDate: workouts.startDate,
            endDate: workouts.endDate,
            itemId: workoutItems.id,
            itemWorkoutId: workoutItems.workoutId,
            exerciseName: exercises.name,
            reps: workoutItems.reps,
            sets: workoutItems.sets,
            restSeconds: workoutItems.restSeconds,
            muscleName: muscles.name,
            stimulusStrength: exerciseMuscles.stimulusStrength,
        })
        .from(workouts)
        .leftJoin(workoutItems, eq(workoutItems.workoutId, workouts.id))
        .leftJoin(exercises, eq(exercises.id, workoutItems.exerciseId))
        .leftJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, workoutItems.exerciseId))
        .leftJoin(muscles, eq(muscles.id, exerciseMuscles.muscleId))
        .where(
            and(
                eq(workouts.studentId, studentId),
                lte(workouts.startDate, todayStr),
                or(gte(workouts.endDate, todayStr), isNull(workouts.endDate))
            )
        )
        .orderBy(asc(workoutItems.position), asc(workoutItems.id));

    const workoutsById = new Map<string, CurrentWorkoutResult>();
    const itemsById = new Map<string, WorkoutItemResult>();

    for (const row of rows) {
        let workout = workoutsById.get(row.workoutId);
        if (!workout) {
            workout = {
                id: row.workoutId,
                studentId: row.studentId,
                prescribedByProfessionalId: row.prescribedByProfessionalId,
                title: row.title,
                startDate: row.startDate,
                endDate: row.endDate,
                items: [],
            };
            workoutsById.set(row.workoutId, workout);
        }

        if (row.itemId === null) continue;

        let item = itemsById.get(row.itemId);
        if (!item) {
            item = {
                workoutId: row.itemWorkoutId ?? row.workoutId,
                id: row.itemId,
                exercise_name: row.exerciseName ?? "",
                reps: row.reps ?? 0,
                sets: row.sets ?? 0,
                restSeconds: row.restSeconds ?? 0,
                muscles: [],
            };
            itemsById.set(row.itemId, item);
            workout.items.push(item);
        }

        if (row.muscleName !== null && row.stimulusStrength !== null) {
            item.muscles.push({ name: row.muscleName, stimulusStrength: row.stimulusStrength });
        }
    }

    return [...workoutsById.values()];
}

export async function getWorkoutSessions(studentId: string) {
    const db = getDb();

    const recentSessions = db
        .select({
            id: workoutSessions.id,
            workoutTitle: workouts.title,
            startedAt: workoutSessions.startedAt,
            completedAt: workoutSessions.completedAt,
            status: workoutSessions.status,
        })
        .from(workoutSessions)
        .innerJoin(workouts, eq(workouts.id, workoutSessions.workoutId))
        .where(eq(workoutSessions.studentId, studentId))
        .orderBy(desc(workoutSessions.startedAt))
        .limit(MAX_RECENT_SESSIONS)
        .as('recent_sessions');

    const rows = await db
        .select({
            sessionId: recentSessions.id,
            workoutTitle: recentSessions.workoutTitle,
            startedAt: recentSessions.startedAt,
            completedAt: recentSessions.completedAt,
            status: recentSessions.status,
            exerciseName: exercises.name,
            actualReps: workoutSessionSets.actualReps,
            actualWeight: workoutSessionSets.actualWeight,
            setNumber: workoutSessionSets.setNumber,
        })
        .from(recentSessions)
        .leftJoin(workoutSessionSets, eq(workoutSessionSets.sessionId, recentSessions.id))
        .leftJoin(exercises, eq(exercises.id, workoutSessionSets.exerciseId))
        .orderBy(desc(recentSessions.startedAt), asc(workoutSessionSets.setNumber));

    const sessions = new Map<string, {
        id: string; workoutTitle: string; startedAt: Date; completedAt: Date | null; status: string;
        exercises: Map<string, { name: string; sets: { reps: number; weight: number }[] }>;
    }>();

    for (const row of rows) {
        let session = sessions.get(row.sessionId);
        if (!session) {
            session = {
                id: row.sessionId,
                workoutTitle: row.workoutTitle,
                startedAt: row.startedAt,
                completedAt: row.completedAt,
                status: row.status,
                exercises: new Map(),
            };
            sessions.set(row.sessionId, session);
        }
        if (!row.exerciseName) continue;
        let exercise = session.exercises.get(row.exerciseName);
        if (!exercise) {
            exercise = { name: row.exerciseName, sets: [] };
            session.exercises.set(row.exerciseName, exercise);
        }
        exercise.sets.push({ reps: row.actualReps ?? 0, weight: Number(row.actualWeight ?? 0) });
    }

    return [...sessions.values()].map((session) => ({
        ...session,
        exercises: [...session.exercises.values()],
        totalVolume: [...session.exercises.values()].reduce(
            (total, exercise) => total + exercise.sets.reduce((sum, set) => sum + set.reps * set.weight, 0), 0,
        ),
    }));
}
