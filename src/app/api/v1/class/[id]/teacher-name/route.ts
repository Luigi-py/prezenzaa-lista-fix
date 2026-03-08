import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const TeacherNameSchema = z.object({
    teacherName: z.string()
        .min(5, "O nome deve ter no mínimo 5 caracteres")
        .max(100, "O nome deve ter no máximo 100 caracteres")
        .regex(/^[a-zA-ZÀ-ÿ\s]+$/, "O nome deve conter apenas letras, espaços e acentos"),
});

// PATCH /api/v1/class/[id]/teacher-name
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
        const { teacherName } = TeacherNameSchema.parse(body);

        const classRef = db.collection("classes").doc(id);
        const doc = await classRef.get();

        if (!doc.exists) {
            return apiError(new Error("Class not found"), 404);
        }

        // Check if user is owner or admin (optional strict check)
        // For now, assuming any teacher can edit (or rely on session.uid === doc.data().teacherId)
        
        await classRef.update({
            teacherName,
            updatedAt: new Date()
        });

        return apiResponse({ message: "Teacher name updated successfully" });

    } catch (error) {
        return apiError(error);
    }
}
