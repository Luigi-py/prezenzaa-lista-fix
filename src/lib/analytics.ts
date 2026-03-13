
import { db } from "@/lib/firebase-admin";
import { resolveStudentDisplayName } from "@/lib/student-name";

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
    isActive?: boolean; // New field for Soft Delete status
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

            // Identificadores válidos para matching (filtrar null/undefined/vazio)
            const studentIdentifiers = [student.uid, student.matricula].filter(Boolean);

            validSessions.forEach(session => {
                const isPresent = studentIdentifiers.length > 0 &&
                    studentIdentifiers.some(id => session.presentStudents.includes(id));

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
            const rawPercentageOccurred = totalSessionsOccurred > 0
                ? Math.round((presentCount / totalSessionsOccurred) * 100)
                : 100; // 100% if no sessions yet
            const percentageOccurred = Math.min(100, Math.max(0, rawPercentageOccurred));

            // Projected % = (Configured - Real Absences) / Configured
            // If Configured is 0 or less than Occurred, use Occurred as baseline.
            const effectiveTotal = Math.max(totalClassesConfigured, totalSessionsOccurred);
            const projectedPresences = effectiveTotal - absences;
            const rawPercentageTotal = effectiveTotal > 0
                ? Math.round((projectedPresences / effectiveTotal) * 100)
                : percentageOccurred;
            const percentageTotal = Math.min(100, Math.max(0, rawPercentageTotal));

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
                uid: student.uid || student.matricula, // Fallback: usar matrícula se uid ausente
                name: resolveStudentDisplayName({
                    candidates: [student.name],
                    matricula: student.matricula,
                    neutralFallback: "Aluno"
                }),
                matricula: student.matricula,
                isActive: student.isActive !== false, // Default to true if undefined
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
            ? Math.min(100, Math.max(0, Math.round(
                studentStats.reduce((acc, s) => acc + s.percentage, 0) / studentStats.length
              )))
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
     * Sincroniza os registros da coleção 'attendance' com base nos dados da coleção 'sessions'.
     * Útil para corrigir inconsistências ou preencher dados faltantes.
     */
    static async syncAttendanceForClass(classId: string, sessions: SessionData[]): Promise<void> {
        // Filtrar apenas sessões fechadas
        const closedSessions = sessions.filter(s => s.status === "CLOSED");
        if (closedSessions.length === 0) return;

        try {
            console.log(`[SYNC] Verificando sincronização para ${closedSessions.length} sessões fechadas...`);
            
            // Buscar todas as sessões fechadas para verificar se já existem registros
            // Isso evita criar duplicatas
            const sessionIds = closedSessions.map(s => s.id);
            
            // Buscar registros existentes em 'attendance' para essas sessões
            // Dividir em lotes de 10 para consulta 'in'
            const existingAttendanceMap = new Map<string, Set<string>>(); // sessionId -> Set<studentId>
            
            for (let i = 0; i < sessionIds.length; i += 10) {
                const batchIds = sessionIds.slice(i, i + 10);
                if (batchIds.length === 0) continue;
                
                const snapshot = await db.collection("attendance")
                    .where("sessionId", "in", batchIds)
                    .get();
                
                snapshot.docs.forEach(doc => {
                    const data = doc.data();
                    if (!existingAttendanceMap.has(data.sessionId)) {
                        existingAttendanceMap.set(data.sessionId, new Set());
                    }
                    existingAttendanceMap.get(data.sessionId)?.add(data.studentId);
                });
            }

            // Preparar operações de escrita
            let batch = db.batch();
            let operationCount = 0;
            const MAX_BATCH_SIZE = 400; // Limite de segurança

            for (const session of closedSessions) {
                const existingStudents = existingAttendanceMap.get(session.id) || new Set();
                
                // Adicionar registros de presença faltantes
                if (session.presentStudents && Array.isArray(session.presentStudents)) {
                    for (const studentId of session.presentStudents) {
                        if (!existingStudents.has(studentId)) {
                            const ref = db.collection("attendance").doc();
                            batch.set(ref, {
                                classId,
                                sessionId: session.id,
                                studentId,
                                status: "present",
                                date: session.date, // Data da sessão
                                createdAt: new Date(),
                                synced: true
                            });
                            operationCount++;
                            
                            // Se atingir limite, comitar e iniciar novo batch
                            if (operationCount >= MAX_BATCH_SIZE) {
                                await batch.commit();
                                console.log(`[SYNC] Batch intermediário comitado (${operationCount} ops)`);
                                batch = db.batch();
                                operationCount = 0;
                            }
                        }
                    }
                }
            }

            // Comitar operações restantes
            if (operationCount > 0) {
                await batch.commit();
                console.log(`[SYNC] Sincronização concluída: ${operationCount} novos registros criados.`);
            } else {
                console.log(`[SYNC] Nenhuma sincronização necessária (dados já consistentes).`);
            }
            
        } catch (error) {
            console.error(`[SYNC] Erro ao sincronizar presenças:`, error);
        }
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
