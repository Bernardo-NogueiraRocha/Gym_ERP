# Workout Management

## Status

Partially implemented. Students can submit requests, approved professionals can register workouts, and students can execute assigned workouts. Editing, request lifecycle, and assignment authorization need further completion and review.

## Actors

- **Student:** submits one open workout request at a time, views assigned workouts, and performs workout sessions.
- **Professional:** after administrator approval, creates workouts for students using exercises, sets, repetitions, and rest intervals.
- **Administrator:** approves professional registrations.

## Student workout request

A request can capture experience level, training priorities, focused muscles, and injury information. The server resolves the student from the session and prevents another request while an open request exists. Professionals can review requests through the current workflow; a complete status, response, and history lifecycle remains to be built.

## Professional workout registration

The current registration action requires an authenticated, approved professional; validates the student, title, date range, and exercise items; and saves the workout plus its items in a transaction. A workout item records exercise order, sets, repetitions, and rest duration.

**Authorization caveat:** the action currently looks up the professional/student assignment, but the rejection for a missing assignment is commented out. Do not rely on or advertise the action as enforcing assigned-student-only creation until that check is restored and tested.

## Workout execution and history

Students can execute an assigned workout and save a session with completed-set data. During execution, they may add additional exercises to that session without changing the assigned workout. See [Workout Execution](workout-execution.md) for session behavior and open decisions.

## Data model

`workouts` belong to students and may reference the prescribing professional. `workout_items` define planned exercises. `workout_requests` capture student requests. `workout_sessions` and `workout_session_sets` record performed activity. See the [Database Model](../../Database_model.md).

## Known gaps

- Workout edit/delete and a complete assignment workflow.
- Student-facing list and status lifecycle for workout requests.
- Enforced professional-to-student authorization at the server boundary.
- Cardio-specific exercise data that does not require repetitions or load.
- More complete history and progress analytics.

Track implementation work in [`TODO.md`](../../../TODO.md#students-professionals-and-workouts).
