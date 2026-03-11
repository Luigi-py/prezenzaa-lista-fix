import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";

// GET /api/v1/student/subjects/[id]
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || session.role?.toUpperCase() !== "STUDENT") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const classId = id;
        const classDoc = await db.collection("classes").doc(classId).get();

        if (!classDoc.exists) {
            return apiError(new Error("Subject not found"), 404);
        }

        const classData = classDoc.data();

        // Check enrollment
        const isEnrolled = classData?.students?.some((s: any) => s.matricula === (session as any).matricula);
        if (!isEnrolled) {
            return apiError(new Error("Student not enrolled in this subject"), 403);
        }

        // Fetch Teacher Name if not present or just to be sure
        let teacherName = classData?.teacherName;
        if (!teacherName && classData?.teacherId) {
            const teacherDoc = await db.collection("users").doc(classData.teacherId).get();
            teacherName = teacherDoc.exists ? teacherDoc.data()?.name : "Professor Indefinido";
        }

        return apiResponse({
            id: classDoc.id,
            name: classData?.className,
            teacherName: teacherName || "Professor Indefinido",
            description: classData?.description || "Sem descrição disponível.",
            schedule: classData?.schedule || "Não informado",
            room: classData?.room || "Não informado",
            syllabusUrl: classData?.syllabusUrl || null, // Added syllabusUrl
            syllabus: classData?.syllabus || {
                content: "Conteúdo não cadastrado.",
                objectives: "Objetivos não cadastrados.",
                bibliographyBasic: "Bibliografia não cadastrada.",
                bibliographyComplementary: "Bibliografia não cadastrada."
            }
        });

    } catch (error) {
        return apiError(error);
    }
}
