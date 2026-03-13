import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";

// GET /api/v1/student/notifications
// Returns personal notifications from user subcollection merged with
// active institutional notices visible to the student.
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

        // 1. Personal notifications from user subcollection (written by system or teacher)
        const personalSnap = await db
            .collection("users")
            .doc(session.uid)
            .collection("notifications")
            .orderBy("createdAt", "desc")
            .limit(20)
            .get();

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const personal: any[] = personalSnap.docs.map(doc => ({
            id: doc.id,
            title: doc.data().title || "Notificação",
            message: doc.data().message || doc.data().content || "",
            date: doc.data().createdAt?.toDate
                ? doc.data().createdAt.toDate().toLocaleDateString("pt-BR")
                : new Date().toLocaleDateString("pt-BR"),
        }));

        // 2. Active institutional notices visible to this student
        const classesSnap = await db.collection("classes").get();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const studentClassIds = classesSnap.docs
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .filter(doc => doc.data().students?.some((s: any) => s.uid === session.uid))
            .map(doc => doc.id);

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const noticesSnap = await db
            .collection("notices")
            .where("expirationDate", ">=", today.toISOString())
            .orderBy("expirationDate", "asc")
            .get();

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const noticeNotifications: any[] = noticesSnap.docs
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map(doc => ({ id: doc.id, ...(doc.data() as any) }))
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .filter((n: any) => {
                if (new Date(n.startDate) > new Date()) return false;
                if (n.target === "all") return true;
                if (n.target === "class") {
                    if (n.targetClassIds && Array.isArray(n.targetClassIds)) {
                        return n.targetClassIds.some((id: string) => studentClassIds.includes(id));
                    }
                    return n.targetId ? studentClassIds.includes(n.targetId) : false;
                }
                return false;
            })
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map((n: any) => ({
                id: `notice-${n.id}`,
                title: n.title || "Aviso",
                message: (n.content || "").slice(0, 120) + ((n.content || "").length > 120 ? "…" : ""),
                date: n.createdAt
                    ? new Date(n.createdAt).toLocaleDateString("pt-BR")
                    : new Date().toLocaleDateString("pt-BR"),
            }));

        // Merge: personal first, then notices (deduplicated by id), max 20
        const seen = new Set<string>();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const merged: any[] = [];
        for (const item of [...personal, ...noticeNotifications]) {
            if (!seen.has(item.id)) {
                seen.add(item.id);
                merged.push(item);
            }
            if (merged.length >= 20) break;
        }

        return apiResponse({ data: merged });

    } catch (error) {
        return apiError(error);
    }
}
