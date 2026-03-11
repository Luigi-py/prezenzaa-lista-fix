import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";

// GET /api/v1/student/notifications
export async function GET(request: Request) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const session = await getSession();
        if (!session || session.role?.toUpperCase() !== "STUDENT") {
            return apiError(new Error("Unauthorized"), 401);
        }

        // Fetch notifications from user's subcollection or global notifications
        // For now, let's assume a subcollection `notifications`
        const notificationsSnapshot = await db.collection("users").doc(session.uid).collection("notifications")
            .orderBy("createdAt", "desc")
            .limit(20)
            .get();

        const notifications = notificationsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            // Ensure dates are strings
            createdAt: doc.data().createdAt?.toDate().toISOString() || new Date().toISOString()
        }));

        // If empty, return some defaults or empty array (User asked to remove mocks, so empty is better, 
        // but maybe seed some system notifications if needed)
        
        return apiResponse({ data: notifications });

    } catch (error) {
        return apiError(error);
    }
}
