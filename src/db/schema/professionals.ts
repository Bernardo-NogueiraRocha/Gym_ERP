import { 
  pgTable, uuid, text, varchar,
  boolean, index} from 'drizzle-orm/pg-core';
import { user } from './auth';

export const professionals = pgTable('professionals', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id')
    .references(() => user.id, { onDelete: 'cascade' })
    .unique(),
  cref: varchar('cref', { length: 20 }),
  specialty: text('specialty'),
  approved : boolean('approved').default(false).notNull()
}, (table) => [
  index('professionals_approved_idx').on(table.approved),
]);