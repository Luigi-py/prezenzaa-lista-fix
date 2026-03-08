import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const NoticeUpdateSchema = z.object({
    title: z.string().min(1).max(100).optional(),
    content: z.string().min(1).optional(),
    startDate: z.string().optional(),
    duration: z.number().min(1).max(365).optional(),
});

// GET /api/v1/notices/[id]
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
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

        const docRef = db.collection("notices").doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return apiError(new Error("Aviso não encontrado"), 404);
        }

        if (doc.data()?.teacherId !== session.uid) {
            return apiError(new Error("Permissão negada"), 403);
        }

        await docRef.delete();

        return apiResponse({ message: "Aviso excluído com sucesso" });

    } catch (error) {
        return apiError(error);
    }
}

// PUT /api/v1/notices/[id]
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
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

        const body = await request.json();
        const data = NoticeUpdateSchema.parse(body);

        const docRef = db.collection("notices").doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return apiError(new Error("Aviso não encontrado"), 404);
        }

        if (doc.data()?.teacherId !== session.uid) {
            return apiError(new Error("Permissão negada"), 403);
        }

        const updates: any = { ...data, updatedAt: new Date().toISOString() };
        
        // Recalculate expiration if start or duration changed
        if (data.startDate || data.duration) {
            const current = doc.data();
            const start = new Date(data.startDate || current?.startDate);
            const duration = data.duration || current?.duration;
            const expiration = new Date(start);
            expiration.setDate(start.getDate() + duration);
            updates.expirationDate = expiration.toISOString();
        }

        await docRef.update(updates);

        return apiResponse({ message: "Aviso atualizado com sucesso" });

    } catch (error) {
        return apiError(error);
    }
}
