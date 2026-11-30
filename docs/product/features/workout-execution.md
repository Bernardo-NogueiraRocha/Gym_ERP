# Workout Execution

## Status

Implemented — with planned improvements.

## 1. Purpose

Allow students to execute assigned workouts, record completed sets, track workout duration, and visualize the muscle groups associated with their completed activities.

## 2. Actors and Permissions

### Students
- Access their assigned workouts.
- Start workout sessions.
- Record completed sets.
- Add exercises to an active workout session.
- Track workout duration.
- View muscle activation based on completed sets.

### Professionals
- Create and assign workouts to students.
- Manage workout exercises, sets, and repetitions.

Currently, only approved professionals can register workouts.

## 3. Main Workflow

1. The student selects an assigned workout.
2. The student opens the workout execution page.
3. The workout session starts when the page loads.
4. The student records completed sets, including weights and repetitions.
5. The student can pause the workout timer.
6. The student can add additional exercises to the active session.
7. Muscle group visualization updates according to completed sets.
8. The student completes the workout session.

## 4. Current Behavior

### Session Date
Students can edit the workout session date.

The session time is currently determined by the application and is not independently editable.

### Workout Duration
- The timer starts when the workout execution page loads.
- Students can pause the timer.
- Duration is calculated in real time.

### Additional Exercises
Students can add exercises that were not included in the assigned workout.

These exercises are associated with the active workout session and do not modify the original assigned workout.

### Muscle Visualization
Muscle groups are highlighted based exclusively on completed sets, rather than merely selected exercises.

## 5. Business Rules

- Workout sessions belong to the student executing the workout.
- Additional exercises must not modify the original assigned workout.
- Muscle activation visualization must consider completed sets only.
- Workout registration is currently restricted to approved professionals.

## 6. Planned Improvements

### Session Time Editing
Allow students to edit the workout session time, enabling more accurate historical records and future attendance-related analysis.

### Saving Additional Exercises to Assigned Workouts
After a session containing additional exercises is completed, ask the student whether they want to save the changes to their assigned workout.

This operation should be explicit and should not silently modify the original workout.

### Student-Created Workouts
Allow students to create their own workout routines.

A possible future workflow:
1. Student creates a workout.
2. Student submits it for professional review.
3. An approved professional evaluates the workout.
4. The professional can approve it, suggest changes, or provide guidance.

This feature requires additional permission rules and a review workflow.

## 7. Open Questions

- Should workout duration exclude paused periods?
- Should students be allowed to edit historical session timestamps?
- Should professionals be able to modify completed sessions?
- Should additional exercises be saved individually or as a complete workout revision?
- Should student-created workouts require approval before execution?
- How should changes to an assigned workout affect historical sessions?