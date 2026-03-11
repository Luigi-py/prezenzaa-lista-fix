import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";

// GET /api/v1/notices/student
export async function GET(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || session.role?.toUpperCase() !== "STUDENT") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Fetch student's enrolled classes
        const classesSnapshot = await db.collection("classes").get();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const studentClassIds = classesSnapshot.docs
            .filter(doc => doc.data().students?.some((s: any) => s.uid === session.uid || s.matricula === (session as any).matricula))
            .map(doc => doc.id);

        const snapshot = await db.collection("notices")
            .where("expirationDate", ">=", today.toISOString())
            .orderBy("expirationDate", "asc")
            .get();

        const activeNotices = snapshot.docs
            .map(doc => ({ id: doc.id, ...doc.data() }))
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .filter((n: any) => {
                const isStarted = new Date(n.startDate) <= new Date();
                if (!isStarted) return false;

                if (n.target === "all") return true;
                if (n.target === "class") {
                    // Check if student is in targetClassIds
                    if (n.targetClassIds && Array.isArray(n.targetClassIds)) {
                        return n.targetClassIds.some((id: string) => studentClassIds.includes(id));
                    }
                    // Legacy check (single targetId)
                    if (n.targetId) {
                        return studentClassIds.includes(n.targetId);
                    }
                    return false;
                }
                return false;
            })
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        return apiResponse({ data: activeNotices });

    } catch (error) {
        return apiError(error);
    }
}
