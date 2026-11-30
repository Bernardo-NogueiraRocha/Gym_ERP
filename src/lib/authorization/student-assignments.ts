export type StudentAssignmentAuthorization = {
  administrator: boolean;
  studentActive: boolean;
  professionalApproved: boolean;
  studentAlreadyAssigned: boolean;
};

export function getStudentAssignmentAuthorizationError(
  authorization: StudentAssignmentAuthorization,
): string | null {
  if (!authorization.administrator) {
    return 'Administrator access is required.';
  }

  if (!authorization.studentActive) {
    return 'Active student not found.';
  }

  if (!authorization.professionalApproved) {
    return 'Approved professional not found.';
  }

  if (authorization.studentAlreadyAssigned) {
    return 'This student has already been assigned to a professional.';
  }

  return null;
}
