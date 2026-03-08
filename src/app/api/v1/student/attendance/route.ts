import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";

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

        const matricula = (session as any).matricula || session.uid; // Try both

        // 1. Get all classes where student is enrolled
        // Ideally we query classes collection.
        // Since students array is in class doc, we need to filter.
        // Optimization: Use a collectionGroup query or denormalized student_classes
        // For now, fetch all classes (admin SDK) and filter in memory (MVP scale)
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
            // 2. Get attendance records (from sessions where student was present)
            // AND we need to know total sessions occurred to calculate absence
            
            // Fetch all sessions for this class that are CLOSED or PAST
            const sessionsSnapshot = await db.collection("sessions")
                .where("classId", "==", cls.id)
                //.where("status", "==", "CLOSED") // Or just all created sessions
                .get();

            const allSessions = sessionsSnapshot.docs.map(doc => ({
                id: doc.id,
                date: doc.data().createdAt?.toDate ? doc.data().createdAt.toDate() : new Date(doc.data().createdAt),
                presentStudents: doc.data().presentStudents || []
            }));

            // Calculate history
            const history = allSessions.map(classSession => {
                // Check if student ID or Matricula is in the present list
                // We use 'session' from outer scope (user session)
                const isPresent = (classSession.presentStudents || []).includes(session.uid) || 
                                  (matricula && (classSession.presentStudents || []).includes(matricula));
                
                return {
                    id: classSession.id,
                    date: classSession.date.toISOString(),
                    subject: (cls as any).className || (cls as any).name,
                    status: isPresent ? "present" : "absent",
                    justification: null 
                };
            });

            // Stats
            // Use configured totalClasses if available, else fallback to 40 or current sessions count (which is bad for projection)
            // Requirement: Use configured totalClasses.
            const configuredTotal = (cls as any).totalClasses;
            
            // If totalClasses is NOT configured, we cannot calculate accurate failure risk
            // We'll use a flag or return null percentage
            const totalClassesToUse = configuredTotal || 40; // Fallback
            
            const totalOccurred = allSessions.length;
            const presences = history.filter(h => h.status === "present").length;
            const absences = totalOccurred - presences;
            
            // Percentage logic:
            // If we use standard academic rule: (Total Classes - Absences) / Total Classes
            // But absences are only from occurred sessions.
            // So: (Configured Total - Real Absences) / Configured Total
            
            const realAbsences = absences; // Absences so far
            const projectedPresences = configuredTotal - realAbsences;
            const percentage = configuredTotal > 0 
                ? Math.round((projectedPresences / configuredTotal) * 100) 
                : 100;

            let status = "ok";
            if (percentage < 75) status = "critical";
            else if (percentage < 80) status = "warning";

            summaries.push({
                subject: (cls as any).className || (cls as any).name,
                totalClasses: configuredTotal || 0, // Show 0 if not configured to indicate issue
                absences: realAbsences,
                presences: presences,
                percentage: Math.max(0, Math.min(100, percentage)),
                status,
                history: history.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            });
        }

        return apiResponse({ data: summaries });

    } catch (error) {
        return apiError(error);
    }
}
