import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { AnalyticsService } from "@/lib/analytics";

// GET /api/v1/classes/[id]/reports
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || session.role !== "teacher") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const classId = id;
        const { searchParams } = new URL(request.url);
        const period = searchParams.get("period") || "all";
        
        // 1. Fetch Class Data
        const classDoc = await db.collection("classes").doc(classId).get();
        if (!classDoc.exists) return apiError(new Error("Class not found"), 404);
        
        const classData = classDoc.data();
        if (classData?.teacherId !== session.uid) return apiError(new Error("Permission denied"), 403);

        const students = classData?.students || [];
        
        // --- ROBUST HYDRATION FIX ---
        // Fetch fresh user data using Matricula (primary key for linking)
        // This ensures we have the correct UID even if the class list is stale.
        const matriculas = students
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map((s: any) => s.matricula)
            .filter(Boolean);

        if (matriculas.length > 0) {
            const userMap = new Map();
            
            // Batch fetch by matricula (chunks of 10)
            const BATCH_SIZE = 10;
            for (let i = 0; i < matriculas.length; i += BATCH_SIZE) {
                const batch = matriculas.slice(i, i + BATCH_SIZE);
                const query = await db.collection("users").where("matricula", "in", batch).get();
                query.docs.forEach(doc => {
                    userMap.set(doc.data().matricula, { ...doc.data(), uid: doc.id });
                });
            }

            // Hydrate student objects in place
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            students.forEach((s: any) => {
                if (s.matricula && userMap.has(s.matricula)) {
                    const freshData = userMap.get(s.matricula);
                    s.uid = freshData.uid; // CRITICAL: Update UID for attendance matching
                    s.name = freshData.name || s.name;
                    s.email = freshData.email || s.email;
                }
            });
        }
        // --- END ROBUST HYDRATION FIX ---

        const totalClassesConfigured = classData?.totalClasses || 0;

        // 2. Fetch Sessions using Shared Logic
        const sessions = await AnalyticsService.getSessionsForClass(classId, period);

        // 3. Calculate Stats using Shared Logic
        const { studentStats, classOverview } = AnalyticsService.calculateClassStats(students, sessions, totalClassesConfigured);

        // 4. Fetch Grades/Activities (Keep existing logic)
        const gradesSnapshot = await db.collection("classes").doc(classId).collection("grades").orderBy("createdAt", "desc").get();
        const activities = gradesSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            date: doc.data().date // ISO String
        }));

        return apiResponse({
            studentStats,
            classOverview,
            activities,
            period
        });

    } catch (error) {
        return apiError(error);
    }
}
