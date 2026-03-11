import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const AnnouncementSchema = z.object({
    title: z.string().min(1, "Título é obrigatório").max(100),
    content: z.string().min(1, "Conteúdo é obrigatório"),
    targetClassIds: z.array(z.string()).min(1, "Selecione pelo menos uma turma"),
});

// GET /api/v1/announcements
export async function GET(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session) return apiError(new Error("Unauthorized"), 401);

        let query = db.collection("announcements").orderBy("createdAt", "desc");

        if (session.role?.toUpperCase() === "TEACHER") {
            // Teacher sees only their own announcements
            query = query.where("teacherId", "==", session.uid);
        } else if (session.role?.toUpperCase() === "STUDENT") {
            // Student sees announcements for their classes
            // 1. Get student classes
            // Ideally we should have a list of class IDs the student is in.
            // For now, let's fetch all classes where student is enrolled.
            const classesSnapshot = await db.collection("classes").get();
            const studentClassIds = classesSnapshot.docs
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .filter(doc => doc.data().students?.some((s: any) => s.uid === session.uid || s.matricula === (session as any).matricula))
                .map(doc => doc.id);

            if (studentClassIds.length === 0) {
                return apiResponse({ data: [] });
            }

            // Firestore "array-contains-any" is limited to 10 items.
            // If student has > 10 classes, we need to split or do client-side filtering.
            // For MVP, let's fetch all (or limit) and filter.
            // Or better: filter where 'targetClassIds' contains ANY of studentClassIds.
            
            // Actually, we can just fetch all recent announcements and filter in memory if volume is low, 
            // or use the query.
            // Let's use array-contains-any for now.
            query = query.where("targetClassIds", "array-contains-any", studentClassIds);
        }

        const snapshot = await query.limit(50).get();
        const announcements = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            createdAt: doc.data().createdAt // ISO String usually
        }));

        return apiResponse({ data: announcements });

    } catch (error) {
        return apiError(error);
    }
}

// POST /api/v1/announcements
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
        const data = AnnouncementSchema.parse(body);

        // Verify teacher owns the classes
        // (Optional for MVP, but good practice)
        
        const docRef = await db.collection("announcements").add({
            ...data,
            teacherId: session.uid,
            teacherName: session.name || "Professor",
            createdAt: new Date().toISOString()
        });

        // Audit Log
        await db.collection("audit_logs").add({
            action: "CREATE_ANNOUNCEMENT",
            resourceId: docRef.id,
            userId: session.uid,
            details: { targetClassIds: data.targetClassIds },
            timestamp: new Date().toISOString()
        });

        return apiResponse({ message: "Recado enviado com sucesso", id: docRef.id }, 201);

    } catch (error) {
        return apiError(error);
    }
}
