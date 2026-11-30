export type WorkoutCreationAuthorization = {
  authenticated: boolean;
  approvedProfessional: boolean;
  /** `null` means the assignment lookup has not been performed yet. */
  assignedToStudent: boolean | null;
};

/**
 * Returns the denial reason for creating a workout, or null when the checks
 * performed so far allow the operation to continue.
 */
export function getWorkoutCreationAuthorizationError(
  authorization: WorkoutCreationAuthorization,
): string | null {
  if (!authorization.authenticated) {
    return 'You must be logged in to register a workout.';
  }

  if (!authorization.approvedProfessional) {
    return 'An approved professional account is required.';
  }

  if (authorization.assignedToStudent === false) {
    return 'This student is not assigned to you.';
  }

  return null;
}
