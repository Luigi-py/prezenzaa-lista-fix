import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const AssignBadgeSchema = z.object({
    badgeId: z.string().min(1),
    reason: z.string().optional()
});

// GET /api/v1/students/[id]/badges
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        // Allow student to see own badges or teacher
        if (!session || (session.uid !== id && session.role !== "teacher")) {
            return apiError(new Error("Unauthorized"), 403);
        }

        const snapshot = await db.collection("users").doc(id).collection("badges").get();
        const studentBadges = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        return apiResponse({ data: studentBadges });
    } catch (error) {
        return apiError(error);
    }
}

// POST /api/v1/students/[id]/badges (Assign)
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || session.role !== "teacher") {
            return apiError(new Error("Unauthorized"), 403);
        }

        const body = await request.json();
        const { badgeId, reason } = AssignBadgeSchema.parse(body);

        // Check if badge exists
        const badgeDoc = await db.collection("badges").doc(badgeId).get();
        if (!badgeDoc.exists) {
            return apiError(new Error("Badge not found"), 404);
        }
        const badgeData = badgeDoc.data();

        // Check for duplication
        const existing = await db.collection("users").doc(id).collection("badges")
            .where("badgeId", "==", badgeId).get();
        
        if (!existing.empty) {
            return apiError(new Error("Estudante já possui esta badge"), 409);
        }

        // Assign
        await db.collection("users").doc(id).collection("badges").add({
            badgeId: badgeId,
            name: badgeData?.name,
            icon: badgeData?.icon,
            color: badgeData?.color || "#3b82f6", // Default blue if not set
            description: badgeData?.description,
            assignedBy: session.uid,
            assignedAt: new Date().toISOString(),
            reason: reason || "Conquista acadêmica"
        });

        // Update XP? (Optional gamification logic)
        // await db.collection("users").doc(id).update({ xp: admin.firestore.FieldValue.increment(100) });

        return apiResponse({ message: "Badge concedida com sucesso" }, 201);

    } catch (error) {
        return apiError(error);
    }
}

// DELETE /api/v1/students/[id]/badges?id=... (Revoke)
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || session.role !== "teacher") return apiError(new Error("Unauthorized"), 403);

        const { searchParams } = new URL(request.url);
        const assignmentId = searchParams.get("id"); // Assignment doc ID

        if (!assignmentId) return apiError(new Error("ID da concessão necessário"), 400);

        await db.collection("users").doc(id).collection("badges").doc(assignmentId).delete();
        
        return apiResponse({ message: "Badge removida" });
    } catch (error) {
        return apiError(error);
    }
}
