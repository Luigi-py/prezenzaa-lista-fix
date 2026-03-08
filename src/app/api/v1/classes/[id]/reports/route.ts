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
        
        // --- HYDRATION FIX: Fetch latest student data from users collection ---
        // Just like in the class list, we need to ensure names are up-to-date.
        // We use getAll() for efficiency if UIDs are available.
        
        const uidsToFetch = students
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .filter((s: any) => s.uid)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map((s: any) => db.collection("users").doc(s.uid));
            
        if (uidsToFetch.length > 0) {
            const userDocs = await db.getAll(...uidsToFetch);
            const userMap = new Map();
            userDocs.forEach(doc => {
                if (doc.exists) {
                    userMap.set(doc.id, doc.data());
                }
            });
            
            // Hydrate student objects in place
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            students.forEach((s: any) => {
                if (s.uid && userMap.has(s.uid)) {
                    const freshData = userMap.get(s.uid);
                    if (freshData.name) s.name = freshData.name;
                    // We can also sync email if needed, but name is the visible part in reports
                }
            });
        }
        // --- END HYDRATION FIX ---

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
