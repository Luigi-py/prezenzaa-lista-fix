
import { db } from "@/lib/firebase-admin";

export interface SessionData {
    id: string;
    status: string;
    date: Date;
    presentStudents: string[];
}

export interface StudentStat {
    uid: string; // or matricula if uid missing
    name: string;
    matricula: string;
    present: number;
    absent: number;
    totalSessions: number;
    percentage: number; // Based on occurred sessions
    projectedPercentage: number; // Based on configured total
    status: "ok" | "warning" | "critical";
    history?: {
        sessionId: string;
        date: string;
        status: "present" | "absent";
    }[];
}

export interface ClassOverview {
    totalStudents: number;
    averageAttendance: number;
    totalSessionsOccurred: number;
    totalClassesConfigured: number;
}

/**
 * Core Analytics Logic to ensure consistency between Teacher and Student views.
 */
export class AnalyticsService {
    
    /**
     * Calculates attendance statistics for a whole class.
     */
    static calculateClassStats(
        students: any[], 
        sessions: SessionData[], 
        totalClassesConfigured: number = 0
    ): { studentStats: StudentStat[], classOverview: ClassOverview } {
        
        // Filter valid sessions (consistency rule #1)
        // A session is valid if it is NOT Cancelled/Void.
        // Open sessions count as occurred? Yes, usually.
        const validSessions = sessions.filter(s => s.status !== "CANCELLED" && s.status !== "VOID");
        const totalSessionsOccurred = validSessions.length;

        // Sort sessions by date (descending for history)
        validSessions.sort((a, b) => b.date.getTime() - a.date.getTime());

        const studentStats: StudentStat[] = students.map(student => {
            let presentCount = 0;
            const history = [];

            validSessions.forEach(session => {
                const isPresent = session.presentStudents.includes(student.uid) || 
                                  session.presentStudents.includes(student.matricula);
                
                if (isPresent) presentCount++;

                history.push({
                    sessionId: session.id,
                    date: session.date.toISOString(),
                    status: isPresent ? "present" : "absent"
                });
            });

            const absences = totalSessionsOccurred - presentCount;
            
            // Percentage Logic (consistency rule #2)
            // Occurred % = (Present / Occurred)
            const percentageOccurred = totalSessionsOccurred > 0 
                ? Math.round((presentCount / totalSessionsOccurred) * 100) 
                : 100; // 100% if no sessions yet

            // Projected % = (Configured - Real Absences) / Configured
            // If Configured is 0 or less than Occurred, use Occurred as baseline.
            const effectiveTotal = Math.max(totalClassesConfigured, totalSessionsOccurred);
            const projectedPresences = effectiveTotal - absences;
            const percentageTotal = effectiveTotal > 0
                ? Math.round((projectedPresences / effectiveTotal) * 100)
                : percentageOccurred;

            // Status Logic - BASED ON REAL ATTENDANCE (Occurred)
            // If we use projected, students get false sense of security early in semester.
            // But if we use Occurred, one absence in first class = 0% -> Critical.
            // Hybrid approach: If totalSessions < 5, be lenient? 
            // Standard: Use Occurred but maybe show projected as "Potential".
            // The user complaint implies "calculations are wrong".
            // Let's use Occurred as the primary "percentage" because that represents "Frequency".
            
            const mainPercentage = percentageOccurred;

            let status: "ok" | "warning" | "critical" = "ok";
            if (mainPercentage < 75) status = "critical";
            else if (mainPercentage < 80) status = "warning";

            return {
                uid: student.uid,
                name: student.name,
                matricula: student.matricula,
                present: presentCount,
                absent: absences,
                totalSessions: totalSessionsOccurred,
                percentage: mainPercentage, // NOW REAL ATTENDANCE
                projectedPercentage: percentageTotal,
                status,
                history // Optional, can be removed for summary views
            };
        });

        // Class Overview
        const avgAttendance = studentStats.length > 0
            ? Math.round(studentStats.reduce((acc, s) => acc + s.percentage, 0) / studentStats.length)
            : 0;

        return {
            studentStats,
            classOverview: {
                totalStudents: students.length,
                averageAttendance: avgAttendance,
                totalSessionsOccurred,
                totalClassesConfigured
            }
        };
    }

    /**
     * Helper to fetch sessions for a class with standardized query
     */
    static async getSessionsForClass(classId: string, period: string = "all"): Promise<SessionData[]> {
        let sessionsQuery = db.collection("sessions").where("classId", "==", classId);
        
        // Date filtering
        const now = new Date();
        if (period === "month") {
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            sessionsQuery = sessionsQuery.where("createdAt", ">=", startOfMonth);
        } else if (period === "semester") {
            const currentMonth = now.getMonth();
            const startOfSemester = new Date(now.getFullYear(), currentMonth < 6 ? 0 : 6, 1);
            sessionsQuery = sessionsQuery.where("createdAt", ">=", startOfSemester);
        }

        // Fetch
        const snapshot = await sessionsQuery.get(); 
        
        return snapshot.docs.map(doc => ({
            id: doc.id,
            status: doc.data().status,
            // Robust date handling: check for Firestore Timestamp (toDate) or ISO string or Date object
            date: doc.data().createdAt?.toDate ? doc.data().createdAt.toDate() : (new Date(doc.data().createdAt) || new Date()),
            presentStudents: doc.data().presentStudents || []
        }));
    }
}
