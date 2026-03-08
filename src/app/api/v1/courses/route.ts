import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const CourseSchema = z.object({
    name: z.string().min(1, "Nome é obrigatório").max(100),
    description: z.string().max(500).optional(),
    duration: z.number().min(1).max(12), // Semestres
    coordinator: z.string().min(1, "Coordenador é obrigatório"),
    status: z.enum(["active", "inactive"]).default("active"),
    image: z.string().url().optional().or(z.literal("")),
});

// GET /api/v1/courses
export async function GET(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || (session.role !== "teacher" && session.role !== "admin")) {
            return apiError(new Error("Unauthorized"), 401);
        }

        const { searchParams } = new URL(request.url);
        const page = Number(searchParams.get("page")) || 1;
        const limit = Number(searchParams.get("limit")) || 10;

        const snapshot = await db.collection("courses").get();
        const courses = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        const start = (page - 1) * limit;
        const end = start + limit;
        const paginated = courses.slice(start, end);

        return apiResponse({
            data: paginated,
            meta: {
                total: courses.length,
                page,
                limit
            }
        });

    } catch (error) {
        return apiError(error);
    }
}

// POST /api/v1/courses
export async function POST(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || (session.role !== "teacher" && session.role !== "admin")) {
            return apiError(new Error("Unauthorized"), 401);
        }

        const body = await request.json();
        const data = CourseSchema.parse(body);

        const docRef = await db.collection("courses").add({
            ...data,
            createdAt: new Date(),
            updatedAt: new Date()
        });

        return apiResponse({
            id: docRef.id,
            message: "Course created successfully"
        }, 201);

    } catch (error) {
        return apiError(error);
    }
}
