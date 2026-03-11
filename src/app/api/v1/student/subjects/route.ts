import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

// Schema for enrolling (POST) or filtering (GET)
const SubjectQuerySchema = z.object({
    page: z.coerce.number().default(1),
    limit: z.coerce.number().default(10),
    status: z.enum(["active", "archived"]).optional(),
});

// GET /student/subjects
export async function GET(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        // console.log("API Session:", session); // DEBUG
        
        if (!session || session.role?.toUpperCase() !== "STUDENT") {
            return apiError(new Error(`Unauthorized. Session: ${JSON.stringify(session)}`), 401);
        }

        const { searchParams } = new URL(request.url);
        const params = Object.fromEntries(searchParams.entries());
        const query = SubjectQuerySchema.parse(params);

        // Fetch Classes
        // In Firestore, we query classes where 'students' array contains user
        // But filtering an array of objects by property is tricky without complex indexing.
        // For now, we fetch all and filter in memory or implement a better schema (students subcollection).
        // Given current structure: classes -> doc -> students: [{matricula: '...'}]

        const classesSnapshot = await db.collection("classes").get();
        const userMatricula = (session as any).matricula;

        const enrolledClasses = classesSnapshot.docs
            .map(doc => ({ id: doc.id, ...doc.data() } as any))
            .filter(cls => cls.students?.some((s: any) => s.matricula === userMatricula));

        // Pagination
        const start = (query.page - 1) * query.limit;
        const end = start + query.limit;
        const paginated = enrolledClasses.slice(start, end);

        // Fetch Teacher Names
        const teacherIds = [...new Set(paginated.map(cls => cls.teacherId).filter(Boolean))];
        const teacherDocs = await Promise.all(
            teacherIds.map(id => db.collection("users").doc(id).get())
        );
        const teacherMap = new Map(
            teacherDocs.map(doc => [doc.id, doc.exists ? (doc.data()?.name || "Professor Indefinido") : "Professor Indefinido"])
        );

        return apiResponse({
            data: paginated.map(cls => ({
                id: cls.id,
                name: cls.className,
                teacherId: cls.teacherId,
                teacherName: cls.teacherName || teacherMap.get(cls.teacherId) || "Professor Indefinido",
                schedule: cls.schedule || "não cadastrado",
                status: "active", // Mock status
                studentsCount: cls.students?.length || 0
            })),
            meta: {
                total: enrolledClasses.length,
                page: query.page,
                limit: query.limit
            }
        });

    } catch (error) {
        return apiError(error);
    }
}
