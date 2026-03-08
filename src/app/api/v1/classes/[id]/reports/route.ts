import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";

// GET /api/v1/classes/[id]/reports
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || session.role !== "teacher") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const classId = id;
        const { searchParams } = new URL(request.url);
        const period = searchParams.get("period") || "all"; // all, month, bimonth, semester
        
        // 1. Fetch Class Data (Students)
        const classDoc = await db.collection("classes").doc(classId).get();
        if (!classDoc.exists) return apiError(new Error("Class not found"), 404);
        
        const classData = classDoc.data();
        if (classData?.teacherId !== session.uid) return apiError(new Error("Permission denied"), 403);

        const students = classData?.students || [];
        const totalClassesConfigured = classData?.totalClasses || 0;

        // 2. Fetch Sessions
        let sessionsQuery = db.collection("sessions").where("classId", "==", classId).orderBy("createdAt", "asc");
        
        // Apply Date Filters (Basic implementation)
        const now = new Date();
        if (period === "month") {
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            sessionsQuery = sessionsQuery.where("createdAt", ">=", startOfMonth);
        } else if (period === "semester") {
            const currentMonth = now.getMonth();
            const startOfSemester = new Date(now.getFullYear(), currentMonth < 6 ? 0 : 6, 1);
            sessionsQuery = sessionsQuery.where("createdAt", ">=", startOfSemester);
        }

        const sessionsSnapshot = await sessionsQuery.get();
        const sessions = sessionsSnapshot.docs.map(doc => ({
            id: doc.id,
            date: doc.data().createdAt.toDate(),
            presentStudents: doc.data().presentStudents || []
        }));

        // 3. Calculate Attendance Stats per Student
        const studentStats = students.map((student: any) => {
            let presentCount = 0;
            sessions.forEach(session => {
                if (session.presentStudents.includes(student.uid) || session.presentStudents.includes(student.matricula)) {
                    presentCount++;
                }
            });

            const totalSessionsInRange = sessions.length;
            // Use configured total if period is 'all', else use occurred sessions
            const baseTotal = period === 'all' && totalClassesConfigured > 0 ? totalClassesConfigured : totalSessionsInRange;
            const effectiveTotal = Math.max(baseTotal, totalSessionsInRange); // Ensure we don't divide by zero or have > 100% if occurred > configured (edge case)
            
            // For report, we usually show % based on Occurred Sessions, but the requirement mentions configured total for general status.
            // Let's provide both: % of Occurred and % of Total Configured (Projection).
            
            const percentageOccurred = totalSessionsInRange > 0 ? Math.round((presentCount / totalSessionsInRange) * 100) : 0;
            
            // Projected Absences calculation
            const absences = totalSessionsInRange - presentCount;
            const percentageTotal = totalClassesConfigured > 0 
                ? Math.round(((totalClassesConfigured - absences) / totalClassesConfigured) * 100) 
                : percentageOccurred;

            return {
                name: student.name,
                matricula: student.matricula,
                present: presentCount,
                absent: absences,
                totalSessions: totalSessionsInRange,
                percentage: percentageOccurred, // For the period report
                projectedPercentage: percentageTotal, // Overall status
                status: percentageTotal < 75 ? "critical" : percentageTotal < 85 ? "warning" : "ok"
            };
        });

        // 4. Fetch Grades/Activities
        const gradesSnapshot = await db.collection("classes").doc(classId).collection("grades").orderBy("createdAt", "desc").get();
        const activities = gradesSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            date: doc.data().date // ISO String
        }));

        // 5. Aggregate Class Overview
        const classOverview = {
            totalStudents: students.length,
            averageAttendance: studentStats.length > 0 
                ? Math.round(studentStats.reduce((acc: number, s: any) => acc + s.percentage, 0) / studentStats.length) 
                : 0,
            totalSessionsOccurred: sessions.length
        };

        return apiResponse({
            studentStats,
            classOverview,
            activities,
            period
        });

    } catch (error) {
        return apiError(error);
    }
}
