import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const GradeSchema = z.object({
    studentId: z.string().optional(), // Optional if creating activity only
    studentName: z.string().optional(),
    title: z.string().min(1, "Título é obrigatório"),
    score: z.coerce.number().min(0, "A nota deve ser no mínimo 0").max(10, "A nota deve ser no máximo 10").optional(),
    weight: z.coerce.number().min(0).default(1),
    term: z.string().optional(), // Added term (bimestre)
    date: z.string().optional(),
    observation: z.string().optional()
});

// GET /api/v1/classes/[id]/grades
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

        const gradesSnapshot = await db.collection("classes").doc(id).collection("grades").orderBy("createdAt", "desc").get();
        const grades = gradesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        return apiResponse({ data: grades });
    } catch (error) {
        return apiError(error);
    }
}

// POST /api/v1/classes/[id]/grades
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
        console.log(`[POST Grade] Class: ${classId}, Body:`, body);

        const { studentId, title, score: rawScore, observation, weight, date, term } = GradeSchema.parse(body);
        
        // Round score to 1 decimal place if provided
        const score = rawScore !== undefined ? Math.round(rawScore * 10) / 10 : undefined;

        // Verify class ownership
        const classDoc = await db.collection("classes").doc(classId).get();
        if (!classDoc.exists) return apiError(new Error("Class not found"), 404);
        if (classDoc.data()?.teacherId !== session.uid) return apiError(new Error("Permission denied"), 403);

        const gradesRef = db.collection("classes").doc(classId).collection("grades");
        const querySnapshot = await gradesRef.where("title", "==", title).limit(1).get();

        if (!querySnapshot.empty) {
            // Update existing assessment
            const doc = querySnapshot.docs[0];
            
            // If studentId and score provided, update specific student score using set/merge for safety
            if (studentId && score !== undefined) {
                const setPayload: any = { 
                    updatedAt: new Date().toISOString(),
                    scores: { [studentId]: score }
                };
                
                if (observation) {
                    setPayload.observations = { [studentId]: observation };
                }
                
                if (weight !== undefined) setPayload.weight = weight;
                if (date) setPayload.date = date;
                if (term) setPayload.term = term;

                await doc.ref.set(setPayload, { merge: true });
            } else {
                // Metadata only update
                const updates: any = { updatedAt: new Date().toISOString() };
                if (weight !== undefined) updates.weight = weight;
                if (date) updates.date = date;
                if (term) updates.term = term;
                await doc.ref.update(updates);
            }

            return apiResponse({ message: "Atividade atualizada com sucesso" });
        } else {
            // Create new assessment
            const newDoc = {
                title,
                date: date || new Date().toISOString(),
                weight: weight || 1,
                term: term || "1º Bimestre", // Default term
                scores: {},
                observations: {},
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            // If initial score provided
            if (studentId && score !== undefined) {
                // @ts-ignore
                newDoc.scores[studentId] = score;
                // @ts-ignore
                if (observation) newDoc.observations[studentId] = observation;
            }

            await gradesRef.add(newDoc);
            return apiResponse({ message: "Atividade criada com sucesso" }, 201);
        }

    } catch (error) {
        return apiError(error);
    }
}
