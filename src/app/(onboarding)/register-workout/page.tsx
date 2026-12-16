import { WorkoutRegisterForm } from "@/components/register-workout/workout-register-form";
import { getSession } from "@/lib/auth-server";
import { AccessDenied } from "@/components/access-denied";
import type { Metadata } from 'next';
import { getWorkoutRequests } from "@/lib/queries/workout-requests";
import { getAssignedStudentList } from "@/lib/queries/students";
import { getProfessionalProfile } from "@/lib/queries/professionals";
import { getExercisesWithMuscles } from "@/lib/queries/exercises";

export const metadata: Metadata = {
  title: 'Register Workout | GYM_ERP',
  description: 'Create and assign custom workouts to students.',
};

export default async function RegisterWorkoutPage() {
    const session = await getSession();

    if (!session) {
        return (
            <AccessDenied message="You must be logged in to access this page." />
        );
    }

    const professionalData = await getProfessionalProfile(session.user.id);

    // If logged in, but not registered as a professional in the database:
    if (!professionalData) {
        return (
            <AccessDenied message="You must be a professional in order to access this page." />
        );
    }

    if (!professionalData.approved) {
        return (
            <AccessDenied message="You must be an approved professional in order to access this page." />
        );
    }

    const [exercise_list, usersData] = await Promise.all([
        getExercisesWithMuscles(),
        getAssignedStudentList(professionalData.id),
    ]);

    // Only surface requests from students this professional is responsible for.
    const assignedStudentIds = new Set(usersData.map((student) => student.student_id));
    const workoutRequest_list = (await getWorkoutRequests()).filter((request) =>
        assignedStudentIds.has(request.studentId)
    );

    return (
        <div>
            <WorkoutRegisterForm
                exercises={exercise_list}
                students={usersData}
                workoutRequests={workoutRequest_list}
            />
        </div>
    );
}
