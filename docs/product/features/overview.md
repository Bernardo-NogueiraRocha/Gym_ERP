# Features Overview

This document describes the features currently implemented in Gym ERP. Planned and exploratory capabilities are documented separately in the product roadmap.

## 1. Authentication and Account Management

### Authentication
- Sign-up with email and password.
- Sign-in and sign-out.
- Forgot-password and password reset flows.
- Google sign-in and account linking.
- Complete registration for users signing up with Google.

### Student Account
- View membership information.
- View membership status.
- View payment schedule.
- Link a Google account.

## 2. Workout Management

### Register Workout (Approved Professionals Only)
- Select students from workout requests or the student list.
- Search for students.
- Add exercises to a workout.
- Define exercise order.
- Configure sets and repetitions.

The create action checks professional approval and student assignment. The policy has unit tests; its database relationship check still needs integration coverage. See [Workout Management](workout-management.md).

### Request Workout (Students)
- Submit workout requests.
- Define training priorities.
- Report injuries.
- Specify experience level.
- Make requests available to professionals.

### Workout Execution (Students)
- Start and record workout sessions based on assigned workouts.
- Set the session date and time (defaults to the current date and time).
- Track workout duration.
- Record completed sets, including weights and repetitions.
- Apply set values to remaining sets.
- Add additional exercises, including exercises targeting other muscle groups or cardio activities.
- Visualize muscle groups associated with completed sets.
- Progress bar based on sets completed x total sets

## 3. Membership Management

### Plans
- Display available plans through plan cards.
- Subscribe to a selected plan.
- Confirm subscription.
- Compare plan features through a feature comparison table.

Subscription creates a pending membership and payment schedule; no payment provider currently collects or confirms payment. See [Membership Management](membership-management.md).

## 4. Feature Management (Administrators)
- Create features.
- Assign features to plans.
- Edit existing features.
- Update the plans associated with each feature.
- Delete features.

## 5. Professional Management

### Professional Verification (Administrators)
- View professional registration requests.
- Approve professional registrations.
- Assign active unassigned students to approved professionals.

---

*Note: This document describes the current implementation. Feature availability may depend on user roles and account status.*
