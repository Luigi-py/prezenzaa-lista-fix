import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const CourseUpdateSchema = z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    duration: z.number().min(1).max(12).optional(),
    coordinator: z.string().min(1).optional(),
    status: z.enum(["active", "inactive"]).optional(),
    image: z.string().url().optional().or(z.literal("")),
});

// GET /api/v1/courses/[id]
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || (session.role !== "teacher" && session.role !== "admin")) {
            return apiError(new Error("Unauthorized"), 401);
        }

        const doc = await db.collection("courses").doc(id).get();
        if (!doc.exists) {
            return apiError(new Error("Course not found"), 404);
        }

        return apiResponse(doc.data());

    } catch (error) {
        return apiError(error);
    }
}

// PATCH /api/v1/courses/[id]
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || (session.role !== "teacher" && session.role !== "admin")) {
            return apiError(new Error("Unauthorized"), 401);
        }

        const body = await request.json();
        const data = CourseUpdateSchema.parse(body);

        await db.collection("courses").doc(id).update({
            ...data,
            updatedAt: new Date()
        });

        return apiResponse({ message: "Course updated successfully" });

    } catch (error) {
        return apiError(error);
    }
}

// DELETE /api/v1/courses/[id]
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || (session.role !== "teacher" && session.role !== "admin")) {
            return apiError(new Error("Unauthorized"), 401);
        }

        await db.collection("courses").doc(id).delete();

        return apiResponse({ message: "Course deleted successfully" });

    } catch (error) {
        return apiError(error);
    }
}
