import { NextResponse } from "next/server";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { join } from "path";
import { readFile, access } from "fs/promises";
import { constants } from "fs";

// GET /api/v1/files/[classId]/[filename]
export async function GET(request: Request, { params }: { params: Promise<{ classId: string, filename: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { classId, filename } = await params;
        const session = await getSession();
        // Access Control: Teacher can download any file. Student only if enrolled.
        // Simplified check for now: Must be logged in.
        // Ideally, check enrollment: db.collection("classes").doc(classId).students.includes(session.matricula)
        if (!session) {
            return apiError(new Error("Unauthorized"), 401);
        }

        const filePath = join(process.cwd(), "storage", "uploads", classId, filename);

        // Security: Prevent path traversal
        if (filePath.includes("..")) {
            return apiError(new Error("Invalid path"), 400);
        }

        try {
            await access(filePath, constants.R_OK);
        } catch {
            return apiError(new Error("File not found"), 404);
        }

        const fileBuffer = await readFile(filePath);
        
        // Determine content type
        let contentType = "application/octet-stream";
        if (filename.endsWith(".pdf")) contentType = "application/pdf";
        else if (filename.endsWith(".zip")) contentType = "application/zip";
        else if (filename.endsWith(".docx")) contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        else if (filename.endsWith(".pptx")) contentType = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
        // ... extend as needed

        return new NextResponse(fileBuffer, {
            headers: {
                "Content-Type": contentType,
                "Content-Disposition": `attachment; filename="${filename}"`
            }
        });

    } catch (error) {
        console.error("File download error:", error);
        return apiError(new Error("Falha no download"), 500);
    }
}
