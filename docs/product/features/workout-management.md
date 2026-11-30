# Workout Management

## Status

Partially implemented. Administrators can assign active unassigned students to approved professionals. Students can submit requests, approved professionals can register workouts for assigned students, and students can execute assigned workouts. Reassignment, unassignment, and the request lifecycle need further completion; broader authorization integration testing remains.

## Actors

- **Student:** submits one open workout request at a time, views assigned workouts, and performs workout sessions.
- **Professional:** after administrator approval, creates workouts for students using exercises, sets, repetitions, and rest intervals.
- **Administrator:** approves professional registrations.
- **Administrator:** assigns active, unassigned students to approved professionals.

## Student assignment

Administrators can use `/assign-students` to view active students without an assignment and approved professionals with their current student counts. Assignments are created by an administrator only. The server rechecks the administrator role, student status, professional approval, and existing assignment before inserting the relationship. A student row is locked during the operation so concurrent assignment requests for the same student are serialized.

The current workflow assigns students but does not yet support changing or removing an assignment from the UI.

## Student workout request

A request can capture experience level, training priorities, focused muscles, and injury information. The server resolves the student from the session and prevents another request while an open request exists. Professionals can review requests through the current workflow; a complete status, response, and history lifecycle remains to be built.

## Professional workout registration

The current registration action requires an authenticated, approved professional; validates the student, title, date range, and exercise items; and saves the workout plus its items in a transaction. A workout item records exercise order, sets, repetitions, and rest duration.

The action rejects a workout request when the selected student is not assigned to the approved professional. The policy is covered by unit tests; the relationship lookup still needs database-backed integration coverage.

## Workout execution and history

Students can execute an assigned workout and save a session with completed-set data. During execution, they may add additional exercises to that session without changing the assigned workout. See [Workout Execution](workout-execution.md) for session behavior and open decisions.

## Data model

`workouts` belong to students and may reference the prescribing professional. `workout_items` define planned exercises. `workout_requests` capture student requests. `workout_sessions` and `workout_session_sets` record performed activity. See the [Database Model](../../Database_model.md).

## Known gaps

- Workout edit/delete and a complete assignment workflow.
- Student-facing list and status lifecycle for workout requests.
- Database-backed integration tests for the professional/student authorization check and a broader audit of protected actions.
- Cardio-specific exercise data that does not require repetitions or load.
- More complete history and progress analytics.

Track implementation work in [`TODO.md`](../../../TODO.md#students-professionals-and-workouts).
