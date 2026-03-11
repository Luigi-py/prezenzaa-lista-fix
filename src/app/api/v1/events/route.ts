import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const EventSchema = z.object({
    title: z.string().min(1).max(100),
    date: z.string(), // Date of event
    targetType: z.enum(["class", "student"]),
    targetId: z.string().min(1), // ClassId or Matricula
    description: z.string().optional()
});

// GET /api/v1/events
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
        today.setHours(0,0,0,0);

        const { searchParams } = new URL(request.url);
        const start = searchParams.get("start") || today.toISOString();
        const end = searchParams.get("end") || new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString();

        let query = db.collection("events")
            .where("date", ">=", start)
            .where("date", "<=", end);

        if (session.role?.toUpperCase() === "TEACHER") {
            query = query.where("teacherId", "==", session.uid);
        } else {
            // Student: Get events for their enrolled classes OR specific target
            // Complex query limitation in Firestore (OR queries limited).
            // Simplified: Fetch events for all classes they are enrolled in.
            // 1. Get student classes
            const classesSnapshot = await db.collection("classes").get();
            const enrolledClasses = classesSnapshot.docs
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .filter(doc => doc.data().students?.some((s: any) => s.matricula === (session as any).matricula))
                .map(doc => doc.id);
            
            // 2. Fetch events where targetId IN enrolledClasses OR targetId == matricula
            // Firestore 'in' limit is 10.
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const targets = [...enrolledClasses, (session as any).matricula];

            // Fetch all events in range and filter in memory (safer for complex logic)
            const allEvents = await db.collection("events")
                .where("date", ">=", start)
                .orderBy("date", "asc")
                .get();
                
            const events = allEvents.docs.map(doc => ({ id: doc.id, ...doc.data() }))
                .filter((e: any) => targets.includes(e.targetId));
                
            return apiResponse({ data: events });
        }
        
        const snapshot = await query.orderBy("date", "asc").get();
        const events = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        return apiResponse({ data: events });

    } catch (error) {
        return apiError(error);
    }
}

// POST /api/v1/events
export async function POST(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || session.role?.toUpperCase() !== "TEACHER") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const body = await request.json();
        const data = EventSchema.parse(body);

        // Conflict Check: Check if teacher has an event at the same time
        const conflictQuery = await db.collection("events")
            .where("teacherId", "==", session.uid)
            .where("date", "==", data.date)
            .get();

        if (!conflictQuery.empty) {
            return apiError(new Error("Conflito de horário: Você já possui um compromisso agendado para este momento."), 409);
        }

        const docRef = await db.collection("events").add({
            ...data,
            teacherId: session.uid,
            createdAt: new Date().toISOString()
        });

        // Audit Log
        await db.collection("audit_logs").add({
            action: "CREATE_EVENT",
            resourceId: docRef.id,
            userId: session.uid,
            details: { title: data.title, date: data.date },
            timestamp: new Date().toISOString()
        });

        return apiResponse({
            id: docRef.id,
            message: "Evento agendado com sucesso"
        }, 201);

    } catch (error) {
        return apiError(error);
    }
}
