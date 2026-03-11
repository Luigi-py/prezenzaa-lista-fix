import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";

// GET /api/v1/student/grades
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

        const matricula = (session as any).matricula;
        const uid = session.uid;

        // Fetch enrolled classes
        const classesSnapshot = await db.collection("classes").get();
        const enrolledClasses = classesSnapshot.docs
            .map(doc => ({ id: doc.id, ...doc.data() }))
            .filter((cls: any) => cls.students?.some((s: any) => s.matricula === matricula));

        const allGrades = [];

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        for (const cls of enrolledClasses as any[]) {
            const gradesSnapshot = await db.collection("classes").doc(cls.id).collection("grades").get();

            for (const gradeDoc of gradesSnapshot.docs) {
                const gradeData = gradeDoc.data();
                // Check if student has a score (by UID or Matricula)
                const score = gradeData.scores?.[uid] ?? gradeData.scores?.[matricula];
                
                if (score !== undefined) {
                    allGrades.push({
                        id: gradeDoc.id,
                        subjectId: cls.id,
                        subjectName: cls.className,
                        value: Number(score),
                        weight: Number(gradeData.weight || 1),
                        type: gradeData.title || "Avaliação",
                        date: gradeData.date || new Date().toISOString(),
                        observation: gradeData.observations?.[uid] || gradeData.observations?.[matricula] || ""
                    });
                }
            }
        }

        return apiResponse({ data: allGrades });

    } catch (error) {
        return apiError(error);
    }
}
