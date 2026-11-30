import test from 'node:test';
import assert from 'node:assert/strict';

import { getWorkoutCreationAuthorizationError } from './workouts';

test('denies an unauthenticated caller', () => {
  assert.equal(
    getWorkoutCreationAuthorizationError({
      authenticated: false,
      approvedProfessional: false,
      assignedToStudent: null,
    }),
    'You must be logged in to register a workout.',
  );
});

test('denies a signed-in user without an approved professional profile', () => {
  assert.equal(
    getWorkoutCreationAuthorizationError({
      authenticated: true,
      approvedProfessional: false,
      assignedToStudent: null,
    }),
    'An approved professional account is required.',
  );
});

test('denies an approved professional when the student is not assigned', () => {
  assert.equal(
    getWorkoutCreationAuthorizationError({
      authenticated: true,
      approvedProfessional: true,
      assignedToStudent: false,
    }),
    'This student is not assigned to you.',
  );
});

test('allows an approved professional assigned to the student', () => {
  assert.equal(
    getWorkoutCreationAuthorizationError({
      authenticated: true,
      approvedProfessional: true,
      assignedToStudent: true,
    }),
    null,
  );
});

test('allows authorization checks to continue before assignment is loaded', () => {
  assert.equal(
    getWorkoutCreationAuthorizationError({
      authenticated: true,
      approvedProfessional: true,
      assignedToStudent: null,
    }),
    null,
  );
});
