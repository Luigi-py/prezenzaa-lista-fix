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
        if (!session || session.role !== "student") {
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
            const matsSnapshot = await cls.ref.collection("materials").get();
            materials.push(...matsSnapshot.docs.map(d => ({
                id: d.id,
                className: cls.data().className,
                classId: cls.id,
                ...d.data()
            })));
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
