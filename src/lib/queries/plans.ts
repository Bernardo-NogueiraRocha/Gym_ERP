import { getDb } from "@/db";
import { plans } from "@/db/schema";
import { eq, sql } from "drizzle-orm";

export type PlanFeature = {
    id: string;
    name: string;
    description: string | null;
};

export type PlanWithFeatures = {
    id: string;
    name: string;
    billingCycle: string;
    basePrice: string;
    features: PlanFeature[];
};

export async function getPlans() {
    const result = await getDb()
        .select()
        .from(plans);

    return result;
}

export async function getPlanById(planId:string) {
    const [result] = await getDb()
        .select()
        .from(plans)
        .where(eq(plans.id,planId));

    return result;
}

function parseJsonColumn(value: unknown): unknown[] {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed : [];
}

function toPlanFeature(value: unknown): PlanFeature {
    const feature = value as Record<string, unknown>;
    return {
        id: String(feature.id),
        name: String(feature.name),
        description: feature.description === null || feature.description === undefined
            ? null
            : String(feature.description),
    };
}

/**
 * Loads the full plan/feature catalog in one database round-trip. The plans
 * page is public and runs on serverless functions with a tiny connection
 * pool; issuing three parallel queries on a cold Supabase transaction-pooler
 * connection can pipeline them and hit the statement timeout.
 */
export async function getPlansWithFeatures(): Promise<{
    plans: PlanWithFeatures[];
    features: PlanFeature[];
    includedFeatureIdsByPlan: Record<string, Set<string>>;
}> {
    const result = await getDb().execute(sql`
        SELECT
            COALESCE(
                (
                    SELECT json_agg(
                        json_build_object(
                            'id', p.id,
                            'name', p.name,
                            'billingCycle', p.billing_cycle,
                            'basePrice', p.base_price::text,
                            'features', COALESCE(
                                (
                                    SELECT json_agg(
                                        json_build_object(
                                            'id', f.id,
                                            'name', f.name,
                                            'description', f.description
                                        )
                                        ORDER BY f.name
                                    )
                                    FROM plan_features pf
                                    JOIN features f ON f.id = pf.feature_id
                                    WHERE pf.plan_id = p.id AND pf.included = true
                                ),
                                '[]'::json
                            )
                        )
                        ORDER BY p.base_price
                    )
                    FROM plans p
                ),
                '[]'::json
            ) AS plans,
            COALESCE(
                (
                    SELECT json_agg(
                        json_build_object(
                            'id', f.id,
                            'name', f.name,
                            'description', f.description
                        )
                        ORDER BY f.name
                    )
                    FROM features f
                ),
                '[]'::json
            ) AS features
    `);

    const row = (result as unknown as Array<Record<string, unknown>>)[0] ?? {};
    const features = parseJsonColumn(row.features).map(toPlanFeature);
    const planRows = parseJsonColumn(row.plans);

    const plansWithFeatures: PlanWithFeatures[] = planRows.map((value) => {
        const plan = value as Record<string, unknown>;
        const planFeatureValues = Array.isArray(plan.features) ? plan.features : [];
        return {
            id: String(plan.id),
            name: String(plan.name),
            billingCycle: String(plan.billingCycle),
            basePrice: String(plan.basePrice),
            features: planFeatureValues.map(toPlanFeature),
        };
    });

    return {
        plans: plansWithFeatures,
        features,
        includedFeatureIdsByPlan: Object.fromEntries(
            plansWithFeatures.map((plan) => [
                plan.id,
                new Set(plan.features.map((feature) => feature.id)),
            ]),
        ),
    };
}
