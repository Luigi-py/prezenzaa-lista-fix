import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const CalendarQuerySchema = z.object({
    start: z.string().optional(),
    end: z.string().optional(),
    type: z.enum(["session", "deadline", "event"]).optional(),
});

const CalendarCreateSchema = z.object({
    title: z.string().min(1),
    start: z.string().datetime(),
    end: z.string().datetime().optional(),
    type: z.literal("event").default("event"),
});

// GET /student/calendar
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

        const { searchParams } = new URL(request.url);
        const params = Object.fromEntries(searchParams.entries());
        const query = CalendarQuerySchema.parse(params);

        // Fetch Classes
        const classesSnapshot = await db.collection("classes").get();
        const studentClasses = classesSnapshot.docs.filter(doc =>
            doc.data().students?.some((s: any) => s.matricula === (session as any).matricula)
        );

        let events: any[] = [];
        for (const cls of studentClasses) {
            // Sessions
            const sessionsSnapshot = await cls.ref.collection("sessions").get();
            events.push(...sessionsSnapshot.docs.map(d => ({
                id: d.id,
                title: `Aula: ${cls.data().className}`,
                start: d.data().startTime,
                end: d.data().endTime,
                type: "session",
                classId: cls.id
            })));

            // Materials (Deadlines/Events)
            const materialsSnapshot = await cls.ref.collection("materials").get();
            events.push(...materialsSnapshot.docs.map(d => ({
                id: d.id,
                title: `Material: ${d.data().title}`,
                start: d.data().classDate,
                type: "material",
                classId: cls.id
            })));
        }

        // Fetch Personal Events
        const personalEventsSnapshot = await db.collection("users").doc(session.uid).collection("personal_events").get();
        events.push(...personalEventsSnapshot.docs.map(d => ({
            id: d.id,
            ...d.data(),
            type: "event"
        })));

        // Filter by date range if provided
        if (query.start) {
            const startDate = new Date(query.start);
            events = events.filter(e => new Date(e.start) >= startDate);
        }
        if (query.end) {
            const endDate = new Date(query.end);
            events = events.filter(e => new Date(e.start) <= endDate);
        }

        // Sort by date (asc)
        events.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

        return apiResponse({
            data: events,
            meta: {
                total: events.length
            }
        });

    } catch (error) {
        return apiError(error);
    }
}

// POST /student/calendar
export async function POST(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || session.role?.toUpperCase() !== "STUDENT") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const body = await request.json();
        const data = CalendarCreateSchema.parse(body);

        // Save to Firestore (personal_events subcollection)
        const docRef = await db.collection("users").doc(session.uid).collection("personal_events").add({
            ...data,
            createdAt: new Date()
        });

        return apiResponse({
            id: docRef.id,
            message: "Event created successfully"
        }, 201);

    } catch (error) {
        return apiError(error);
    }
}
