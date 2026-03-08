import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const ClassSchema = z.object({
    name: z.string().min(1, "Nome é obrigatório").max(100),
    period: z.string().min(1, "Período é obrigatório").regex(/^\d{4}\.\d$/, "Formato inválido (ex: 2024.1)"),
    year: z.number().min(2000).max(2100),
    subject: z.string().min(1, "Disciplina é obrigatória"),
    gamification: z.object({
        enabled: z.boolean().default(false),
        pointsPerAttendance: z.number().default(10),
        badgesEnabled: z.boolean().default(true)
    }).optional()
});

// GET /api/v1/classes
export async function GET(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || session.role !== "teacher") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const snapshot = await db.collection("classes")
            .where("teacherId", "==", session.uid)
            .orderBy("createdAt", "desc")
            .get();

        const classes = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        return apiResponse({ data: classes });

    } catch (error) {
        return apiError(error);
    }
}

// POST /api/v1/classes
export async function POST(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || session.role !== "teacher") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const body = await request.json();
        const data = ClassSchema.parse(body);

        const docRef = await db.collection("classes").add({
            ...data,
            teacherId: session.uid,
            studentsCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        });

        return apiResponse({
            id: docRef.id,
            message: "Turma criada com sucesso"
        }, 201);

    } catch (error) {
        return apiError(error);
    }
}
