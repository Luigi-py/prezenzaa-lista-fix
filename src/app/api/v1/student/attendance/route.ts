import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { AnalyticsService } from "@/lib/analytics";

// GET /api/v1/student/attendance
export async function GET(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || session.role !== "student") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const matricula = (session as any).matricula || session.uid;

        // 1. Get all classes where student is enrolled
        const classesSnapshot = await db.collection("classes").get();
        
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const enrolledClasses = classesSnapshot.docs
            .map(doc => ({ id: doc.id, ...doc.data() }))
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .filter((cls: any) => 
                cls.students?.some((s: any) => s.uid === session.uid || s.matricula === matricula)
            );

        const summaries = [];

        for (const cls of enrolledClasses) {
            // 2. Fetch Sessions using Shared Logic
            const sessions = await AnalyticsService.getSessionsForClass(cls.id, "all");

            // 3. Calculate Stats for this specific student
            // We use the same shared function but only care about this student's result
            const studentInfo = { uid: session.uid, matricula, name: "Self" }; // Minimal info needed
            const { studentStats } = AnalyticsService.calculateClassStats([studentInfo], sessions, (cls as any).totalClasses || 0);
            
            const myStat = studentStats[0];

            summaries.push({
                subject: (cls as any).className || (cls as any).name,
                totalClasses: myStat.projectedPercentage < 100 ? (cls as any).totalClasses : myStat.totalSessions, // UX decision: show configured if lagging, else occurred? Or stick to stats.
                // Let's align with the new StudentStat structure or keep the API contract.
                // The API expects: totalClasses, absences, presences, percentage, status, history.
                
                totalClasses: (cls as any).totalClasses || myStat.totalSessions,
                totalOccurred: myStat.totalSessions,
                absences: myStat.absent,
                presences: myStat.present,
                percentage: myStat.projectedPercentage, // Use projected for status
                status: myStat.status,
                history: myStat.history?.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()) || []
            });
        }

        return apiResponse({ data: summaries });

    } catch (error) {
        return apiError(error);
    }
}
