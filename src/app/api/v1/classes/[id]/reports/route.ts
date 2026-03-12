import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { AnalyticsService } from "@/lib/analytics";

// GET /api/v1/classes/[id]/reports - VERSÃO CORRIGIDA
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(ip)) {
        return apiError(new Error("Rate limit exceeded"), 429);
    }

    try {
        const { id } = await params;
        const session = await getSession();
        if (!session || session.role?.toLowerCase() !== "teacher") {
            return apiError(new Error("Unauthorized"), 401);
        }

        const classId = id;
        const { searchParams } = new URL(request.url);
        const period = searchParams.get("period") || "all";
        
        console.log(`[REPORTS] Iniciando consulta para turma: ${classId}`);
        
        // 1. Fetch Class Data com tratamento de erro robusto
        let classDoc;
        try {
            classDoc = await db.collection("classes").doc(classId).get();
        } catch (error) {
            console.error(`[REPORTS] Erro ao buscar turma ${classId}:`, error);
            return apiError(new Error("Erro ao acessar dados da turma"), 500);
        }
        
        if (!classDoc.exists) {
            console.log(`[REPORTS] Turma ${classId} não encontrada`);
            return apiError(new Error("Class not found"), 404);
        }
        
        const classData = classDoc.data();
        if (classData?.teacherId !== session.uid) {
            console.log(`[REPORTS] Permissão negada para professor ${session.uid} na turma ${classId}`);
            return apiError(new Error("Permission denied"), 403);
        }

        const students = classData?.students || [];
        console.log(`[REPORTS] Turma ${classId}: ${students.length} alunos matriculados`);
        
        // 2. ROBUST HYDRATION FIX - Garantir dados frescos dos alunos
        if (students.length > 0) {
            console.log(`[REPORTS] Hidratar dados dos alunos...`);
            const matriculas = students
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .map((s: any) => s.matricula)
                .filter(Boolean);

            if (matriculas.length > 0) {
                const userMap = new Map();
                
                // Buscar em lotes de 10 (limite do Firestore)
                const BATCH_SIZE = 10;
                for (let i = 0; i < matriculas.length; i += BATCH_SIZE) {
                    const batch = matriculas.slice(i, i + BATCH_SIZE);
                    try {
                        const query = await db.collection("users").where("matricula", "in", batch).get();
                        query.docs.forEach(doc => {
                            userMap.set(doc.data().matricula, { ...doc.data(), uid: doc.id });
                        });
                    } catch (error) {
                        console.error(`[REPORTS] Erro ao buscar lote de usuários:`, error);
                        // Continuar com os dados existentes se houver erro
                    }
                }

                // Hidratar objetos de alunos
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                students.forEach((s: any) => {
                    if (s.matricula && userMap.has(s.matricula)) {
                        const freshData = userMap.get(s.matricula);
                        s.uid = freshData.uid; // CRÍTICO: Atualizar UID para matching de presenças
                        s.name = freshData.name || s.name;
                        s.email = freshData.email || s.email;
                    }
                });
            }
        }

        const totalClassesConfigured = classData?.totalClasses || 0;

        // 3. Fetch Sessions com tratamento de índice ausente
        console.log(`[REPORTS] Buscando sessões da turma...`);
        let sessions = [];
        try {
            sessions = await AnalyticsService.getSessionsForClass(classId, period);
            console.log(`[REPORTS] ${sessions.length} sessões encontradas`);
        } catch (error: any) {
            if (error.code === 9 || error.message?.includes("FAILED_PRECONDITION")) {
                console.log(`[REPORTS] Índice composto ausente, usando fallback...`);
                // Fallback: Buscar sem ordenação e ordenar na memória
                try {
                    const sessionsSnapshot = await db.collection("sessions")
                        .where("classId", "==", classId)
                        .get();
                    
                    sessions = sessionsSnapshot.docs.map(doc => ({
                        id: doc.id,
                        status: doc.data().status,
                        date: doc.data().createdAt?.toDate ? doc.data().createdAt.toDate() : (new Date(doc.data().createdAt) || new Date()),
                        presentStudents: doc.data().presentStudents || []
                    }));
                    
                    // Ordenar por data (descendente)
                    sessions.sort((a, b) => b.date.getTime() - a.date.getTime());
                    
                    // Aplicar filtro de período manualmente se necessário
                    if (period !== "all") {
                        const now = new Date();
                        let cutoffDate = new Date(0); // Início do tempo
                        
                        if (period === "month") {
                            cutoffDate = new Date(now.getFullYear(), now.getMonth(), 1);
                        } else if (period === "semester") {
                            const currentMonth = now.getMonth();
                            cutoffDate = new Date(now.getFullYear(), currentMonth < 6 ? 0 : 6, 1);
                        }
                        
                        sessions = sessions.filter(s => s.date >= cutoffDate);
                    }
                    
                    console.log(`[REPORTS] Fallback bem-sucedido: ${sessions.length} sessões`);
                } catch (fallbackError) {
                    console.error(`[REPORTS] Erro no fallback:`, fallbackError);
                    // Retornar dados vazios mas válidos
                    sessions = [];
                }
            } else {
                console.error(`[REPORTS] Erro ao buscar sessões:`, error);
                sessions = []; // Continuar com array vazio
            }
        }

        // 4. Calculate Stats com lógica aprimorada
        console.log(`[REPORTS] Calculando estatísticas...`);
        let studentStats = [];
        let classOverview = {
            totalStudents: students.length,
            averageAttendance: 0,
            totalSessionsOccurred: 0,
            totalClassesConfigured: totalClassesConfigured
        };
        
        try {
            const statsResult = AnalyticsService.calculateClassStats(students, sessions, totalClassesConfigured);
            studentStats = statsResult.studentStats;
            classOverview = statsResult.classOverview;
            console.log(`[REPORTS] Estatísticas calculadas: ${studentStats.length} alunos`);
        } catch (calcError) {
            console.error(`[REPORTS] Erro ao calcular estatísticas:`, calcError);
            // Criar estatísticas básicas em caso de erro
            studentStats = students.map(student => ({
                uid: student.uid || student.matricula,
                name: student.name,
                matricula: student.matricula,
                present: 0,
                absent: 0,
                totalSessions: 0,
                percentage: 0,
                projectedPercentage: 0,
                status: "ok" as const,
                history: []
            }));
        }

        // 5. Fetch Grades/Activities
        console.log(`[REPORTS] Buscando atividades/notas...`);
        let activities = [];
        try {
            const gradesSnapshot = await db.collection("classes").doc(classId).collection("grades").orderBy("createdAt", "desc").get();
            activities = gradesSnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                date: doc.data().date // ISO String
            }));
            console.log(`[REPORTS] ${activities.length} atividades encontradas`);
        } catch (gradesError) {
            console.error(`[REPORTS] Erro ao buscar atividades:`, gradesError);
            activities = []; // Continuar sem atividades
        }

        // 6. Verificar e corrigir inconsistências críticas (AUTO-HEALING)
        console.log(`[REPORTS] Verificando inconsistências...`);
        
        // Verificar se há sessões fechadas sem registros de presença
        const closedSessions = sessions.filter(s => s.status === "CLOSED");
        let syncTriggered = false;

        if (closedSessions.length > 0) {
            try {
                // Verificar amostra rápida: se não houver registros para a última sessão fechada
                const lastSession = closedSessions[0]; // Já ordenado por data desc
                const attendanceCheck = await db.collection("attendance")
                    .where("sessionId", "==", lastSession.id)
                    .limit(1)
                    .get();
                
                if (attendanceCheck.empty && lastSession.presentStudents.length > 0) {
                    console.warn(`[REPORTS] ⚠️ Inconsistência detectada: Sessão ${lastSession.id} tem alunos mas sem registros em 'attendance'. Iniciando sincronização...`);
                    
                    // Disparar sincronização em background (não aguardar para não travar resposta)
                    // Mas como é serverless, idealmente deveríamos aguardar ou usar queue.
                    // Dado o volume baixo esperado, vamos aguardar para garantir consistência imediata na próxima carga.
                    await AnalyticsService.syncAttendanceForClass(classId, sessions);
                    syncTriggered = true;
                }
            } catch (attendanceError) {
                console.error(`[REPORTS] Erro ao verificar presenças:`, attendanceError);
            }
        }

        console.log(`[REPORTS] Relatório gerado com sucesso!`);
        
        return apiResponse({
            studentStats,
            classOverview,
            activities,
            period,
            // Adicionar flag informativa se houve correção
            meta: {
                syncTriggered,
                dataSource: "sessions_primary"
            }
        });

    } catch (error) {
        console.error(`[REPORTS] Erro geral:`, error);
        return apiError(error);
    }
}