import { 
  pgTable, uuid, integer, index} from 'drizzle-orm/pg-core';
import { workouts } from './workouts';
import { exercises } from './exercises';

export const workoutItems = pgTable('workout_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  workoutId: uuid('workout_id').references(
    () => workouts.id, { onDelete: 'cascade', onUpdate: 'cascade' }
  ).notNull(),
  exerciseId: uuid('exercise_id').references(
    () => exercises.id, { onDelete: 'restrict', onUpdate: 'cascade' }
  ).notNull(),
  position: integer('position').notNull().default(0),
  sets: integer('sets').notNull(),
  reps: integer('reps').notNull(),
  restSeconds: integer('rest_seconds').default(30).notNull(),
}, (table) => [
  index('workout_items_workout_position_idx').on(table.workoutId, table.position),
  index('workout_items_exercise_id_idx').on(table.exerciseId),
]);
