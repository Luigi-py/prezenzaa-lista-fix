import { NextResponse } from "next/server";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { join } from "path";
import { writeFile, mkdir } from "fs/promises";
import { v4 as uuidv4 } from "uuid";

// POST /api/v1/upload
export async function POST(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || session.role !== "teacher") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const formData = await request.formData();
        const file = formData.get("file") as File;
        const classId = formData.get("classId") as string;

        if (!file) {
            return apiError(new Error("No file uploaded"), 400);
        }

        if (!classId) {
            return apiError(new Error("Class ID is required"), 400);
        }

        // Validate File Type
        const allowedTypes = [
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-powerpoint",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "application/zip",
            "application/x-zip-compressed"
        ];

        // Basic MIME check (can be spoofed, but sufficient for this level)
        if (!allowedTypes.includes(file.type)) {
            // Allow some loose matching if browser sends different mime for zip/docs
            const ext = file.name.split('.').pop()?.toLowerCase();
            const allowedExts = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'zip'];
            if (!ext || !allowedExts.includes(ext)) {
                return apiError(new Error("Tipo de arquivo não permitido."), 400);
            }
        }

        // Validate Size (50MB)
        if (file.size > 50 * 1024 * 1024) {
            return apiError(new Error("Arquivo excede o limite de 50MB."), 400);
        }

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

        // Ensure directory exists
        // Storing in public/uploads for simplicity in this demo environment, 
        // but normally would be private storage.
        // To secure it, we would put it outside public and serve via API.
        // Let's use a "secure" local folder pattern: ./storage/uploads
        const uploadDir = join(process.cwd(), "storage", "uploads", classId);
        await mkdir(uploadDir, { recursive: true });

        const uniqueName = `${uuidv4()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
        const filePath = join(uploadDir, uniqueName);

        await writeFile(filePath, buffer);

        // Return the secure download URL (served by another API endpoint)
        // /api/v1/files/[classId]/[filename]
        const downloadUrl = `/api/v1/files/${classId}/${uniqueName}`;

        return apiResponse({
            url: downloadUrl,
            filename: file.name,
            size: file.size,
            type: file.type,
            uploadDate: new Date().toISOString()
        });

    } catch (error) {
        console.error("Upload error:", error);
        return apiError(new Error("Falha no upload do arquivo"), 500);
    }
}
