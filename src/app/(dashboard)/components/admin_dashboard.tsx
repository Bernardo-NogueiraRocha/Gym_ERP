import Link from 'next/link';
import { Button } from "@/components/ui/button";
import AnalyticsChart from '@/components/admin-charts/example'
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getAdminDashboardData } from '@/lib/queries/admin';

export function ActionButtons() {
    return (
        <div className="grid grid-cols-2 gap-2">
            {/* First Button */}
            <Link href="/sign-up">
                <Button variant="link">
                    Register Student
                </Button>
            </Link>

            {/* Second Button */}
            <Link href="/sign-up">
                <Button variant="link">
                    Register Professional
                </Button>
            </Link>
        </div>
    );
}

export async function AdminDashboard({ userName }: { userName: string }) {
    const {
        totalStudents,
        activeStudents,
        suspendedStudents,
        cancelledStudents,
        totalProfessionals,
        histogram: histogramActiveStudents,
    } = await getAdminDashboardData();

    return (
        <div>
            <Card>
                <CardHeader>
                    <CardTitle>Active Students by Date</CardTitle>
                </CardHeader>
                <CardContent>
                    <AnalyticsChart data={histogramActiveStudents} />
                </CardContent>
            </Card>
            <h1>Hello, {userName}</h1>
            <div className="my-4 flex flex-wrap gap-3">
                <Link href="/register-features">
                    <Button variant="outline">Manage Plan Features</Button>
                </Link>
                <Link href="/verify-professionals">
                    <Button variant="outline">Verify Professionals</Button>
                </Link>
                <Link href="/assign-students">
                    <Button variant="outline">Assign Students</Button>
                </Link>
            </div>
            <p>Total number of students: {totalStudents}</p>
            <p>Total number of active students: {activeStudents}</p>
            <p>Total number of suspended students: {suspendedStudents}</p>
            <p>Total number of cancelled students: {cancelledStudents}</p>
            <p>Total number of professionals:{totalProfessionals}</p>
            <ActionButtons />
        </div>
    );
}
