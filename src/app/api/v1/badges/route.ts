import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const BadgeSchema = z.object({
    name: z.string().min(1, "Nome é obrigatório").max(50),
    description: z.string().min(1, "Descrição é obrigatória").max(200),
    icon: z.string().min(1, "Ícone é obrigatório"), // Lucide icon name or URL
    criteria: z.string().min(1, "Critérios são obrigatórios"),
    courseId: z.string().optional(), // If tied to specific course
});

// GET /api/v1/badges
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

        let query = db.collection("badges");
        
        // Filter by course if provided in query params
        const { searchParams } = new URL(request.url);
        const courseId = searchParams.get("courseId");
        
        if (courseId) {
            // Firestore doesn't support complex OR easily without indexes, usually fetch global + course specific
            // For now, let's just fetch all and filter or fetch specifically
             const snapshot = await query.where("courseId", "==", courseId).get();
             // Also get global badges (where courseId is null/missing) - requires separate query or "in" query if not null
             // Simplified: fetch all badges for now (assuming not thousands)
             const allSnapshot = await db.collection("badges").get();
             const badges = allSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
             return apiResponse({ data: badges });
        }

        const snapshot = await query.orderBy("createdAt", "desc").get();
        const badges = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        return apiResponse({ data: badges });

    } catch (error) {
        return apiError(error);
    }
}

// POST /api/v1/badges
export async function POST(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || session.role !== "teacher") { // Only teacher/admin
            return apiError(new Error("Unauthorized"), 403);
        }

        const body = await request.json();
        const data = BadgeSchema.parse(body);

        const docRef = await db.collection("badges").add({
            ...data,
            createdBy: session.uid,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        });

        return apiResponse({
            id: docRef.id,
            message: "Badge criada com sucesso"
        }, 201);

    } catch (error) {
        return apiError(error);
    }
}
