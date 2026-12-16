import { getDb } from "@/db";
import { memberships, students } from '@/db/schema';
import { and, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";

const LIVE_STATUSES = ['pending', 'active'] as const;

export async function getMembershipPlanId(userId: string) {
    // Single round-trip: join the profile and its live membership instead of
    // querying the student first.
    const [membership] = await getDb()
        .select({ planId: memberships.planId })
        .from(students)
        .innerJoin(memberships, eq(memberships.studentId, students.id))
        .where(
            and(
                eq(students.userId, userId),
                inArray(memberships.status, [...LIVE_STATUSES]),
            ),
        )
        .limit(1);

    return membership?.planId ?? null;
}

export async function getMembershipUser(userId: string) {
    // Single round-trip: prefer a live membership, otherwise the most recent
    // membership (live statuses sort before historical ones).
    const [row] = await getDb()
        .select(getTableColumns(memberships))
        .from(students)
        .innerJoin(memberships, eq(memberships.studentId, students.id))
        .where(eq(students.userId, userId))
        .orderBy(
            desc(sql`case when ${memberships.status} in ('pending', 'active') then 1 else 0 end`),
            desc(memberships.startDate),
        )
        .limit(1);

    return row;
}
