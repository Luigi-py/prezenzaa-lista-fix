import fs from 'fs';
import path from 'path';
import { db } from "@/lib/firebase-admin";

const UPLOAD_DIR = path.join(process.cwd(), "storage", "uploads");

export async function deletePhysicalFile(url: string) {
    try {
        // Extract relative path from URL or verify if it matches local storage pattern
        // URL format: /api/v1/files/[classId]/[filename]
        // Storage path: storage/uploads/[classId]/[filename]
        
        if (!url || !url.includes("/api/v1/files/")) {
            console.warn(`[FileManager] Skipping delete for non-local file: ${url}`);
            return false;
        }

        const parts = url.split("/api/v1/files/");
        if (parts.length < 2) return false;

        const relativePath = parts[1]; // [classId]/[filename]
        const filePath = path.join(UPLOAD_DIR, ...relativePath.split("/"));

        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log(`[FileManager] Deleted file: ${filePath}`);
            
            // Check if directory is empty and remove it if so
            const dirPath = path.dirname(filePath);
            if (fs.readdirSync(dirPath).length === 0) {
                fs.rmdirSync(dirPath);
                console.log(`[FileManager] Removed empty directory: ${dirPath}`);
            }
            return true;
        } else {
            console.warn(`[FileManager] File not found for deletion: ${filePath}`);
            return false;
        }
    } catch (error) {
        console.error("[FileManager] Error deleting file:", error);
        return false;
    }
}

export async function scanAndRestoreFiles(classId: string) {
    const results = {
        restored: 0,
        errors: 0,
        details: [] as string[]
    };

    try {
        const classDir = path.join(UPLOAD_DIR, classId);
        
        if (!fs.existsSync(classDir)) {
            results.details.push("Diretório da turma não encontrado no disco.");
            return results;
        }

        const files = fs.readdirSync(classDir);
        
        // Get existing materials from DB
        const materialsSnapshot = await db.collection("classes").doc(classId).collection("materials").get();
        const existingUrls = new Set<string>();
        materialsSnapshot.docs.forEach(doc => {
            const data = doc.data();
            if (data.url) existingUrls.add(data.url);
        });

        for (const file of files) {
            const fileUrl = `/api/v1/files/${classId}/${file}`;
            
            if (!existingUrls.has(fileUrl)) {
                // Found orphan file! Restore it.
                try {
                    console.log(`[FileManager] Restoring orphan file: ${file}`);
                    
                    // Try to infer metadata from filename
                    // Format used in upload: uuid-filename.ext or similar
                    // But we just use the filename as title if we can't parse
                    
                    const title = file.length > 36 ? file.substring(37) : file; // Rough guess if UUID prefix
                    const isPdf = file.toLowerCase().endsWith('.pdf');
                    const isImage = /\.(jpg|jpeg|png|gif|webp)$/i.test(file);
                    const isVideo = /\.(mp4|webm)$/i.test(file);
                    
                    let type = 'link';
                    if (isPdf) type = 'pdf';
                    else if (isImage) type = 'image';
                    else if (isVideo) type = 'video';

                    await db.collection("classes").doc(classId).collection("materials").add({
                        title: `[Restaurado] ${title}`,
                        type,
                        url: fileUrl,
                        createdAt: new Date().toISOString(),
                        classDate: new Date().toISOString().split('T')[0],
                        isVisible: false, // Restore as hidden/draft
                        restoredAt: new Date().toISOString()
                    });

                    results.restored++;
                    results.details.push(`Restaurado: ${file}`);
                } catch (err) {
                    console.error(`Error restoring ${file}:`, err);
                    results.errors++;
                    results.details.push(`Erro ao restaurar ${file}`);
                }
            }
        }

    } catch (error) {
        console.error("[FileManager] Scan error:", error);
        results.errors++;
        results.details.push("Erro crítico ao escanear arquivos.");
    }

    return results;
}
