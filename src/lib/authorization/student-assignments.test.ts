import test from 'node:test';
import assert from 'node:assert/strict';

import { getStudentAssignmentAuthorizationError } from './student-assignments';

const validAssignment = {
  administrator: true,
  studentActive: true,
  professionalApproved: true,
  studentAlreadyAssigned: false,
};

test('denies assignment changes by non-administrators', () => {
  assert.equal(
    getStudentAssignmentAuthorizationError({ ...validAssignment, administrator: false }),
    'Administrator access is required.',
  );
});

test('only allows active students to be assigned', () => {
  assert.equal(
    getStudentAssignmentAuthorizationError({ ...validAssignment, studentActive: false }),
    'Active student not found.',
  );
});

test('only allows assignment to approved professionals', () => {
  assert.equal(
    getStudentAssignmentAuthorizationError({ ...validAssignment, professionalApproved: false }),
    'Approved professional not found.',
  );
});

test('rejects students who already have an assignment', () => {
  assert.equal(
    getStudentAssignmentAuthorizationError({ ...validAssignment, studentAlreadyAssigned: true }),
    'This student has already been assigned to a professional.',
  );
});

test('allows an administrator to assign an active, unassigned student to an approved professional', () => {
  assert.equal(getStudentAssignmentAuthorizationError(validAssignment), null);
});
