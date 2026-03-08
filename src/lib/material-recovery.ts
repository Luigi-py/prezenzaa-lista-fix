import { db } from "@/lib/firebase-admin";
import { Material } from "@/actions/teacher";

export async function recoverMaterials(classId: string, options: { 
    checkPhysicalFiles?: boolean, 
    userRole?: string 
} = {}): Promise<{ success: boolean; data?: Material[]; message?: string }> {
    try {
        console.log(`[MaterialRecovery] Starting recovery for class: ${classId}`);

        // 1. Connection Check
        if (!db) {
            throw new Error("Database connection unavailable");
        }

        // 2. Fetch Materials from Firestore
        // Using a robust query that handles missing fields gracefully
        const materialsRef = db.collection("classes").doc(classId).collection("materials");
        
        // Timeout promise to handle slow connections
        const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error("Connection timeout")), 15000) // Increased timeout
        );

        // We remove complex server-side ordering to avoid "Missing Index" errors
        // and perform sorting in memory, which is safer for this scale of data.
        const fetchPromise = materialsRef.get();

        // Race between fetch and timeout
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const snapshot: any = await Promise.race([fetchPromise, timeoutPromise]);

        if (snapshot.empty) {
            console.log(`[MaterialRecovery] No materials found for class ${classId}`);
            return { success: true, data: [] };
        }

        // 3. Reconstruct Data with Type Safety & Permissions
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const materials: Material[] = snapshot.docs.map((doc: any) => {
            const data = doc.data();
            
            // Handle Firestore Timestamp or Date or String
            let createdAtIso = new Date().toISOString();
            if (data.createdAt) {
                if (typeof data.createdAt.toDate === 'function') {
                    createdAtIso = data.createdAt.toDate().toISOString();
                } else if (data.createdAt instanceof Date) {
                    createdAtIso = data.createdAt.toISOString();
                } else {
                    createdAtIso = String(data.createdAt);
                }
            }

            return {
                id: doc.id,
                title: data.title || "Sem título",
                type: data.type || "link",
                url: data.url || "",
                createdAt: createdAtIso,
                classDate: data.classDate || "",
                targetMatricula: data.targetMatricula || null,
                isVisible: data.isVisible !== false, // Defaults to true if missing
                restoredAt: data.restoredAt || null
            } as Material;
        });

        // Sort in memory (Newest classDate first, then Newest createdAt)
        materials.sort((a, b) => {
            const dateA = a.classDate || "";
            const dateB = b.classDate || "";
            const cmp = dateB.localeCompare(dateA);
            if (cmp !== 0) return cmp;
            
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });

        // 4. Physical File Validation (Optional - Performance Heavy)
        if (options.checkPhysicalFiles) {
            // This would check if file exists on disk for 'pdf/image/video' types
            // We skip implementation here to avoid circular dependency loop with file-manager
            // or we can dynamically import if needed.
            // For now, we trust the DB record but could flag broken links.
        }

        // 5. Cache Strategy
        // In a server action, we rely on Next.js 'unstable_cache' or standard caching.
        // Since this is a direct helper, we assume the caller handles high-level caching.
        // But we return a clean, serializable object ready for caching.

        console.log(`[MaterialRecovery] Successfully recovered ${materials.length} materials`);
        
        return { 
            success: true, 
            data: materials 
        };

    } catch (error: any) {
        console.error("[MaterialRecovery] Critical failure:", error);
        
        // Error Classification
        let userMessage = "Erro ao recuperar materiais.";
        if (error.message === "Connection timeout") {
            userMessage = "Tempo limite excedido. Verifique sua conexão.";
        } else if (error.code === 14) { // Firestore Unavailable
            userMessage = "Serviço indisponível temporariamente.";
        }

        return { 
            success: false, 
            message: userMessage,
            // Return empty array on error to prevent UI crash if caller doesn't check success strictly?
            // Better to let caller handle the error state.
        };
    }
}
