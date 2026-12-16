import test from 'node:test';
import assert from 'node:assert/strict';

import {
  closeTestDatabase,
  getTestDb,
  hasTestDatabase,
  skipWithoutTestDatabase,
  truncateAllTables,
} from '@/testing/db';
import { createTestPlan } from '@/testing/fixtures';
import * as schema from '@/db/schema';
import { getPlansWithFeatures } from './plans';

test.beforeEach(async () => {
  if (!hasTestDatabase) return;
  await truncateAllTables();
});

test.after(async () => {
  if (!hasTestDatabase) return;
  await closeTestDatabase();
});

test(
  'getPlansWithFeatures returns ordered plans, all features, and included feature sets',
  { skip: skipWithoutTestDatabase },
  async () => {
    const expensive = await createTestPlan({ name: 'Expensive', basePrice: '299.90' });
    const cheap = await createTestPlan({ name: 'Cheap', basePrice: '49.90' });
    const noFeatures = await createTestPlan({ name: 'Empty', basePrice: '99.90' });

    const db = getTestDb();
    const [basic, excluded] = await db
      .insert(schema.features)
      .values([
        { name: 'Basic', description: 'Basic access' },
        { name: 'Not included', description: null },
      ])
      .returning();

    await db.insert(schema.planFeatures).values([
      { planId: cheap.id, featureId: basic.id, included: true },
      { planId: cheap.id, featureId: excluded.id, included: false },
      { planId: expensive.id, featureId: basic.id, included: true },
    ]);

    const result = await getPlansWithFeatures();

    assert.deepEqual(
      result.plans.map((plan) => plan.id),
      [cheap.id, noFeatures.id, expensive.id],
    );
    assert.deepEqual(
      result.features.map((feature) => feature.name),
      ['Basic', 'Not included'],
    );
    assert.deepEqual(
      result.plans.find((plan) => plan.id === cheap.id)?.features.map((feature) => feature.id),
      [basic.id],
    );
    assert.deepEqual(
      result.plans.find((plan) => plan.id === noFeatures.id)?.features,
      [],
    );
    assert.deepEqual(
      [...(result.includedFeatureIdsByPlan[cheap.id] ?? [])],
      [basic.id],
    );
    assert.equal(result.includedFeatureIdsByPlan[noFeatures.id]?.size, 0);
  },
);
