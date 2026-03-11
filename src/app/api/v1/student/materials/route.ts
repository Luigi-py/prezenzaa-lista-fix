import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { z } from "zod";

const MaterialQuerySchema = z.object({
    page: z.coerce.number().default(1),
    limit: z.coerce.number().default(10),
    subjectId: z.string().optional(),
    type: z.enum(["pdf", "video", "image", "link"]).optional(),
});

// GET /student/materials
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

        const { searchParams } = new URL(request.url);
        const params = Object.fromEntries(searchParams.entries());
        const query = MaterialQuerySchema.parse(params);

        // Fetch Classes first
        const classesSnapshot = await db.collection("classes").get();
        const studentClasses = classesSnapshot.docs.filter(doc =>
            doc.data().students?.some((s: any) => s.matricula === (session as any).matricula)
        );

        let materials: any[] = [];
        for (const cls of studentClasses) {
            // Filter materials by visibility
            // Only fetch materials where isVisible is NOT false
            const matsSnapshot = await cls.ref.collection("materials")
                .where("isVisible", "!=", false) // Firestore supports != false if index exists, or we filter in memory
                .get();
            
            // Note: Firestore != operator requires an index and only works if field exists.
            // If field is missing, it's considered true.
            // Safe bet: Fetch all and filter in memory to handle missing fields correctly as true.
            
            // Re-fetching all without where clause to be safe and filtering in JS
            const allMatsSnapshot = await cls.ref.collection("materials").get();
            
            materials.push(...allMatsSnapshot.docs
                .map(d => ({
                    id: d.id,
                    className: cls.data().className,
                    classId: cls.id,
                    ...d.data()
                }))
                // Strict visibility check: explicit false means hidden. Undefined or true means visible.
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .filter((m: any) => m.isVisible !== false)
            );
        }

        // Filter
        if (query.subjectId) materials = materials.filter(m => m.classId === query.subjectId);
        if (query.type) materials = materials.filter(m => m.type === query.type);

        // Sort by date (desc)
        materials.sort((a, b) => new Date(b.classDate).getTime() - new Date(a.classDate).getTime());

        // Pagination
        const start = (query.page - 1) * query.limit;
        const end = start + query.limit;
        const paginated = materials.slice(start, end);

        return apiResponse({
            data: paginated,
            meta: {
                total: materials.length,
                page: query.page,
                limit: query.limit
            }
        });

    } catch (error) {
        return apiError(error);
    }
}
