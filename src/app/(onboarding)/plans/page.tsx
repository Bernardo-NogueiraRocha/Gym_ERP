import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { getPlansWithFeatures } from "@/lib/queries/plans";
import { getMembershipPlanId } from "@/lib/queries/memberships";
import { PlanCards } from "@/components/plans/plan-cards";

export const dynamic = "force-dynamic";

export default async function PlansPage() {
    const requestHeaders = await headers();
    const [{ plans, features, includedFeatureIdsByPlan }, session] = await Promise.all([
        getPlansWithFeatures(),
        // The plans catalog is public. A transient session lookup failure must
        // not turn the whole page into a 500 error.
        auth.api.getSession({ headers: requestHeaders }).catch(() => null),
    ]);

    const userId = session?.user?.id ?? null;

    const membershipPlanId = userId
        ? await getMembershipPlanId(userId).catch(() => null)
        : null;

    return (
        <div>
            <PlanCards
                plansArray={plans}
                membershipPlanId={membershipPlanId}
                features={features}
                includedFeatureIdsByPlan={includedFeatureIdsByPlan}
            />
        </div>
    );
}
