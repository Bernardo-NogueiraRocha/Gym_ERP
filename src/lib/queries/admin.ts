import { sql } from "drizzle-orm";
import { getDb } from "@/db";

export type AdminDashboardData = {
  totalStudents: number;
  activeStudents: number;
  suspendedStudents: number;
  cancelledStudents: number;
  totalProfessionals: number;
  histogram: { date: string; total: number }[];
};

function toNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value ?? 0);
}

/**
 * Fetches every administrator dashboard metric in a single round-trip: scalar
 * subqueries for the counters plus a JSON aggregate for the active-students
 * histogram.
 */
export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const result = await getDb().execute(sql`
    SELECT
      (SELECT count(*)::int FROM students) AS total_students,
      (SELECT count(*)::int FROM students WHERE status = 'active') AS active_students,
      (SELECT count(*)::int FROM students WHERE status = 'suspended') AS suspended_students,
      (SELECT count(*)::int FROM students WHERE status = 'cancelled') AS cancelled_students,
      (SELECT count(*)::int FROM professionals) AS total_professionals,
      COALESCE(
        (
          SELECT json_agg(json_build_object('date', d.day, 'total', d.total) ORDER BY d.day)
          FROM (
            SELECT DATE(u.created_at) AS day, count(*)::int AS total
            FROM students s
            JOIN "user" u ON u.id = s.user_id
            WHERE s.status = 'active'
            GROUP BY DATE(u.created_at)
          ) d
        ),
        '[]'::json
      ) AS histogram
  `);

  const row = (result as unknown as Array<Record<string, unknown>>)[0] ?? {};
  const rawHistogram = row.histogram;
  const parsedHistogram =
    typeof rawHistogram === "string" ? JSON.parse(rawHistogram) : rawHistogram;

  return {
    totalStudents: toNumber(row.total_students),
    activeStudents: toNumber(row.active_students),
    suspendedStudents: toNumber(row.suspended_students),
    cancelledStudents: toNumber(row.cancelled_students),
    totalProfessionals: toNumber(row.total_professionals),
    histogram: Array.isArray(parsedHistogram)
      ? parsedHistogram.map((entry) => ({
          date: String((entry as { date: unknown }).date),
          total: toNumber((entry as { total: unknown }).total),
        }))
      : [],
  };
}
