import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const NoticeSchema = z.object({
    title: z.string().min(1, "Título é obrigatório").max(100),
    content: z.string().min(1, "Conteúdo é obrigatório"),
    startDate: z.string().refine((date) => !isNaN(Date.parse(date)), { message: "Data inválida" }),
    duration: z.number().min(1, "Duração deve ser positiva").max(365),
    target: z.enum(["all", "class"]).default("all"),
    targetId: z.string().optional(),
});

// GET /api/v1/notices
export async function GET(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session) {
            return apiError(new Error("Unauthorized"), 401);
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let query = db.collection("notices");

        if (session.role === "teacher") {
             // Teacher sees all their notices (active or expired)
             const snapshot = await query.where("teacherId", "==", session.uid).orderBy("createdAt", "desc").get();
             const notices = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
             return apiResponse({ data: notices });
        } else {
             // Student sees only active notices
             // Filter in memory for complex date logic or use simple query
             // We need notices where:
             // 1. startDate <= today
             // 2. expirationDate >= today
             
             const snapshot = await query.orderBy("startDate", "desc").get(); // Get all and filter (for simplicity with Firestore range limitations)
             
             const notices = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
                .filter((notice: any) => {
                    const start = new Date(notice.startDate);
                    const end = new Date(notice.expirationDate);
                    return start <= new Date() && end >= today;
                });
             
             return apiResponse({ data: notices });
        }

    } catch (error) {
        return apiError(error);
    }
}

// POST /api/v1/notices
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
        const data = NoticeSchema.parse(body);

        // Calculate Expiration
        const start = new Date(data.startDate);
        const expiration = new Date(start);
        expiration.setDate(start.getDate() + data.duration);

        // Validate Retroactive (Allow today)
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        if (start < yesterday) {
            return apiError(new Error("Data de início não pode ser retroativa"), 400);
        }

        const docRef = await db.collection("notices").add({
            ...data,
            expirationDate: expiration.toISOString(),
            teacherId: session.uid,
            createdAt: new Date().toISOString()
        });

        return apiResponse({
            id: docRef.id,
            message: "Aviso criado com sucesso"
        }, 201);

    } catch (error) {
        return apiError(error);
    }
}
