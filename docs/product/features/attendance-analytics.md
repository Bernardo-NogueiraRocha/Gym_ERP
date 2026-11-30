# Attendance and Occupancy Analytics

## Status

Proposed

## 1. Context

Gym administrators may need to understand how students use the gym throughout the day and identify periods of higher demand.

Workout sessions provide information about training activities, but they do not necessarily represent the actual physical presence of students.

## 2. Objective

Provide reliable attendance and occupancy information to support operational decisions, such as staff allocation and gym capacity planning.

## 3. Proposed Functionality

- Register student visits independently of workout sessions.
- Support check-in and check-out operations.
- Explore QR Code-based attendance registration.
- Consider integrations with physical access control systems.
- Display occupancy trends by day and time.
- Identify peak occupancy periods.
- Display average and maximum occupancy.
- Provide individual attendance history.

## 4. Data Requirements

Potential attendance records:

- Student identifier
- Gym identifier
- Check-in timestamp
- Check-out timestamp
- Registration source
- Record status

## 5. Business Rules

- A student should not have multiple active visits at the same gym.
- Check-out must occur after check-in.
- Repeated requests must not create duplicate visits.
- Incomplete visits must be identifiable.
- Automatically corrected records must be distinguishable from manually confirmed records.

## 6. Data Quality Considerations

Workout sessions and physical attendance must remain separate concepts.

A workout session indicates a recorded training activity, whereas an attendance record represents a visit to the gym.

Metrics must identify their data source and avoid presenting estimated occupancy as confirmed physical presence.

## 7. Future Improvements

- QR Code registration.
- Turnstile integration.
- Capacity configuration.
- Historical occupancy comparisons.
- Advanced occupancy analytics.

## 8. Open Questions

- Should students register visits manually or through an access control integration?
- How should incomplete visits be handled?
- Should administrators be able to correct attendance records?
- What privacy requirements apply to attendance tracking?