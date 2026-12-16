import { getCurrentWorkoutsWithItems, getWorkoutSessions } from "@/lib/queries/students";
import { CurrentWorkoutsSection } from "./current-workouts-section";
import { WorkoutCalendarPanel } from "./workout-calendar-panel";
import { WorkoutSessionsSection } from "./workout-sessions-section";

export async function StudentDashboard({ studentId }: { studentId: string }) {
    const [currentWorkouts, sessions] = await Promise.all([
        getCurrentWorkoutsWithItems(studentId),
        getWorkoutSessions(studentId),
    ]);
    const workoutDates = [...new Set(sessions.map((session) => {
        const date = new Date(session.startedAt);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    }))];

    return (
        <div className="mx-auto mt-5 max-w-5xl space-y-8 px-4">
            <CurrentWorkoutsSection workouts={currentWorkouts} />

            <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                <WorkoutSessionsSection sessions={sessions} />
                <WorkoutCalendarPanel workoutDates={workoutDates} />
            </section>
        </div>
    );
}
