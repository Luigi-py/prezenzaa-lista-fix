import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";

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

        const studentId = session.uid;
        const studentMatricula = session.matricula;

        // 1. Fetch Classes where student is enrolled (by matricula)
        // We iterate all classes because 'students' is an array of objects
        const classesSnapshot = await db.collection("classes").get();
        
        const enrolledClasses = classesSnapshot.docs
            .map(doc => ({ id: doc.id, ...doc.data() }))
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .filter((c: any) => c.students?.some((s: any) => s.matricula === studentMatricula));

        const summaries = [];

        for (const classData of enrolledClasses) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const c: any = classData;
            
            // 2. Fetch Grades for this class
            const gradesSnapshot = await db.collection("classes").doc(c.id).collection("grades").get();
            const grades = [];

            for (const gDoc of gradesSnapshot.docs) {
                const gData = gDoc.data();
                
                // Check if student has a score in this grade doc
                // Supports both new map format (scores: { uid: val }) and old dot notation if migrated
                const score = gData.scores?.[studentId] ?? gData.scores?.[studentMatricula];
                const observation = gData.observations?.[studentId] ?? gData.observations?.[studentMatricula];

                if (score !== undefined) {
                    grades.push({
                        id: gDoc.id,
                        subjectId: c.id,
                        subjectName: c.name || c.className,
                        value: Number(score),
                        weight: Number(gData.weight || 1),
                        type: gData.title,
                        term: gData.term || "1º Bimestre",
                        date: gData.date || gData.createdAt,
                        observation: observation || null
                    });
                }
            }

            // 3. Calculate Average
            const totalWeight = grades.reduce((acc, g) => acc + g.weight, 0);
            const weightedSum = grades.reduce((acc, g) => acc + (g.value * g.weight), 0);
            const average = totalWeight > 0 ? weightedSum / totalWeight : 0;

            // 4. Fetch Attendance Stats
            const sessionsSnapshot = await db.collection("sessions")
                .where("classId", "==", c.id)
                .get();
            
            const totalSessions = sessionsSnapshot.size;
            let presences = 0;

            if (totalSessions > 0) {
                sessionsSnapshot.forEach(doc => {
                    const sessionData = doc.data();
                    if (sessionData.presentStudents?.includes(studentId)) {
                        presences++;
                    }
                });
            }

            const attendancePercentage = totalSessions > 0 
                ? Math.round((presences / totalSessions) * 100) 
                : 100;

            // 5. Determine Status
            let status = "cursando";
            
            // Check if Class is Concluded (marked by teacher)
            // Assuming 'status' field in class document: "ACTIVE" | "ARCHIVED" | "CONCLUDED"
            const isConcluded = c.status === "CONCLUDED" || c.status === "ARCHIVED";

            if (isConcluded) {
                // Final Assessment Logic
                if (attendancePercentage < 75) {
                    status = "reprovado"; // Reprovado por falta
                } else if (average >= 7) {
                    status = "aprovado";
                } else if (average < 5) {
                    status = "reprovado"; // Reprovado por nota
                } else {
                    status = "recuperacao";
                }
            } else {
                status = "cursando"; // Always cursando if not concluded
            }

            // Get Teacher Name
            let teacherName = "Professor";
            if (c.teacherId) {
                const teacherDoc = await db.collection("users").doc(c.teacherId).get();
                if (teacherDoc.exists) {
                    teacherName = teacherDoc.data()?.name || "Professor";
                }
            }

            summaries.push({
                subjectId: c.id,
                subjectName: c.name || c.className,
                teacherName,
                average,
                status,
                isConcluded, // Pass this flag to frontend
                grades: grades.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
                attendance: attendancePercentage,
                absences: totalSessions - presences,
                totalClasses: totalSessions
            });
        }

        return apiResponse({ data: summaries });

    } catch (error) {
        return apiError(error);
    }
}
