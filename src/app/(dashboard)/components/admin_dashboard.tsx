import Link from 'next/link';
import { Button } from "@/components/ui/button";
import AnalyticsChart from '@/components/admin-charts/example'
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getAdminDashboardData } from '@/lib/queries/admin';

export function ActionButtons() {
    return (
        <div className="grid grid-cols-2 gap-2">
            <Button
                nativeButton={false}
                render={<Link href="/sign-up" />}
                variant="link"
            >
                Register Student
            </Button>

            <Button
                nativeButton={false}
                render={<Link href="/sign-up" />}
                variant="link"
            >
                Register Professional
            </Button>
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
                <Button
                    nativeButton={false}
                    render={<Link href="/register-features" prefetch={false} />}
                    variant="outline"
                >
                    Manage Plan Features
                </Button>
                <Button
                    nativeButton={false}
                    render={<Link href="/verify-professionals" prefetch={false} />}
                    variant="outline"
                >
                    Verify Professionals
                </Button>
                <Button
                    nativeButton={false}
                    render={<Link href="/assign-students" prefetch={false} />}
                    variant="outline"
                >
                    Assign Students
                </Button>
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
