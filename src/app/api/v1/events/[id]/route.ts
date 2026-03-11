import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const EventUpdateSchema = z.object({
    title: z.string().min(1).max(100).optional(),
    description: z.string().optional(),
    date: z.string().optional(),
    targetType: z.enum(["class", "student"]).optional(),
    targetId: z.string().optional()
});

// DELETE /api/v1/events/[id]
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || session.role?.toUpperCase() !== "TEACHER") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const docRef = db.collection("events").doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return apiError(new Error("Evento não encontrado"), 404);
        }

        if (doc.data()?.teacherId !== session.uid) {
            return apiError(new Error("Permissão negada"), 403);
        }

        await docRef.delete();

        // Audit Log
        await db.collection("audit_logs").add({
            action: "DELETE_EVENT",
            resourceId: id,
            userId: session.uid,
            timestamp: new Date().toISOString()
        });

        return apiResponse({ message: "Evento excluído com sucesso" });

    } catch (error) {
        return apiError(error);
    }
}

// PUT /api/v1/events/[id]
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || session.role?.toUpperCase() !== "TEACHER") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const body = await request.json();
        const data = EventUpdateSchema.parse(body);

        const docRef = db.collection("events").doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return apiError(new Error("Evento não encontrado"), 404);
        }

        if (doc.data()?.teacherId !== session.uid) {
            return apiError(new Error("Permissão negada"), 403);
        }

        // Conflict Check: Check if teacher has an event at the same time (excluding current event)
        if (data.date) {
            const conflictQuery = await db.collection("events")
                .where("teacherId", "==", session.uid)
                .where("date", "==", data.date)
                .get();

            // Filter out self
            const conflicts = conflictQuery.docs.filter(d => d.id !== id);
            if (conflicts.length > 0) {
                return apiError(new Error("Conflito de horário: Você já possui um compromisso agendado para este momento."), 409);
            }
        }

        const updates = { ...data, updatedAt: new Date().toISOString() };
        await docRef.update(updates);

        // Audit Log
        await db.collection("audit_logs").add({
            action: "UPDATE_EVENT",
            resourceId: id,
            userId: session.uid,
            details: updates,
            timestamp: new Date().toISOString()
        });

        return apiResponse({ message: "Evento atualizado com sucesso" });

    } catch (error) {
        return apiError(error);
    }
}
