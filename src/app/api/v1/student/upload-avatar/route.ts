import { NextResponse } from "next/server";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { join } from "path";
import { writeFile, mkdir } from "fs/promises";
import { v4 as uuidv4 } from "uuid";
import { db } from "@/lib/firebase-admin";

// POST /api/v1/student/upload-avatar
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

        const formData = await request.formData();
        const file = formData.get("file") as File;

        if (!file) {
            return apiError(new Error("No file uploaded"), 400);
        }

        // Validate File Type
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowedTypes.includes(file.type)) {
            return apiError(new Error("Tipo de arquivo não permitido. Use JPG, PNG ou WEBP."), 400);
        }

        // Validate Size (2MB)
        if (file.size > 2 * 1024 * 1024) {
            return apiError(new Error("Arquivo excede o limite de 2MB."), 400);
        }

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

        // Save to storage/avatars
        const uploadDir = join(process.cwd(), "public", "avatars");
        await mkdir(uploadDir, { recursive: true });

        const uniqueName = `${session.uid}-${uuidv4()}.${file.type.split('/')[1]}`;
        const filePath = join(uploadDir, uniqueName);

        await writeFile(filePath, buffer);

        // Update User Profile in DB
        // Public URL: /avatars/[filename]
        const publicUrl = `/avatars/${uniqueName}`;
        
        await db.collection("users").doc(session.uid).update({
            avatarUrl: publicUrl,
            updatedAt: new Date().toISOString()
        });

        return apiResponse({
            url: publicUrl,
            message: "Avatar atualizado com sucesso"
        });

    } catch (error) {
        console.error("Avatar upload error:", error);
        return apiError(new Error("Falha no upload da foto"), 500);
    }
}
