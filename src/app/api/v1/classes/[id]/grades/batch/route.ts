import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const BatchGradesSchema = z.object({
    activityId: z.string().min(1),
    grades: z.array(z.object({
        studentId: z.string().min(1),
        score: z.coerce.number().min(0).max(10),
        observation: z.string().optional()
    }))
});

// POST /api/v1/classes/[id]/grades/batch
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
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
        const body = await request.json();
        const { activityId, grades } = BatchGradesSchema.parse(body);

        // Verify class ownership
        const classDoc = await db.collection("classes").doc(classId).get();
        if (!classDoc.exists) return apiError(new Error("Class not found"), 404);
        if (classDoc.data()?.teacherId !== session.uid) return apiError(new Error("Permission denied"), 403);

        const activityRef = db.collection("classes").doc(classId).collection("grades").doc(activityId);
        const activityDoc = await activityRef.get();

        if (!activityDoc.exists) {
            return apiError(new Error("Atividade não encontrada"), 404);
        }

        // Prepare updates
        const setPayload: any = { 
            updatedAt: new Date().toISOString(),
            scores: {},
            observations: {}
        };

        grades.forEach(grade => {
            const roundedScore = Math.round(grade.score * 10) / 10;
            setPayload.scores[grade.studentId] = roundedScore;
            if (grade.observation) {
                setPayload.observations[grade.studentId] = grade.observation;
            }
        });

        await activityRef.set(setPayload, { merge: true });

        // Audit Log
        await db.collection("audit_logs").add({
            action: "BATCH_GRADE_UPDATE",
            resourceId: activityId,
            classId,
            userId: session.uid,
            details: { count: grades.length },
            timestamp: new Date().toISOString()
        });

        return apiResponse({ message: "Notas atualizadas com sucesso" });

    } catch (error) {
        return apiError(error);
    }
}
