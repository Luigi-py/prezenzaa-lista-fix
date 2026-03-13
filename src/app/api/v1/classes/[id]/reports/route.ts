import { db } from "@/lib/firebase-admin";
import { getSession } from "@/actions/auth";
import { checkRateLimit, apiResponse, apiError } from "@/lib/api-utils";
import { AnalyticsService } from "@/lib/analytics";
import { resolveStudentDisplayName, isGenericStudentName } from "@/lib/student-name";

interface ResolvedPresentStudent {
    id: string;
    name: string;
    matricula: string;
}

function normalizeIdentifier(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const normalized = value.trim();
    return normalized.length > 0 ? normalized : null;
}

function registerResolvedStudent(
    directory: Map<string, ResolvedPresentStudent>,
    student: { uid?: string; matricula?: string; name?: string }
) {
    const uid = normalizeIdentifier(student.uid);
    const matricula = normalizeIdentifier(student.matricula);
    const name = resolveStudentDisplayName({
        candidates: [normalizeIdentifier(student.name)],
        matricula
    });

    if (!uid && !matricula) return;

    const resolvedStudent: ResolvedPresentStudent = {
        id: uid || matricula || "",
        name,
        matricula: matricula || "N/A"
    };

    [uid, matricula].filter(Boolean).forEach((identifier) => {
        const key = identifier as string;
        const existing = directory.get(key);

        directory.set(key, {
            id: existing?.id || resolvedStudent.id || key,
            name: resolveStudentDisplayName({
                candidates: [existing?.name, resolvedStudent.name],
                matricula: existing?.matricula || resolvedStudent.matricula
            }),
            matricula: existing?.matricula && existing.matricula !== "N/A"
                ? existing.matricula
                : resolvedStudent.matricula
        });
    });
}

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

            // Salvar nomes originais do classes.students ANTES de qualquer hidratação
            const originalNames = new Map<string, string>();
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            students.forEach((s: any) => {
                if (s.matricula && s.name) {
                    originalNames.set(s.matricula, s.name);
                }
            });

            const matriculas = students
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .map((s: any) => s.matricula)
                .filter(Boolean);

            const userMap = new Map();

            if (matriculas.length > 0) {
                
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
                        s.name = resolveStudentDisplayName({
                            candidates: [freshData.name, s.name],
                            matricula: s.matricula
                        });
                        s.email = freshData.email || s.email;
                    }
                });
            }

            // FALLBACK: Para alunos que NÃO foram encontrados por matrícula na coleção users,
            // tentar buscar diretamente pelo UID já existente no classes.students (se houver).
            // Isso cobre o caso onde o aluno tem UID válido mas a matrícula no doc users é diferente ou ausente.
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const unhydratedStudents = students.filter((s: any) => s.uid && !userMap.has(s.matricula));
            if (unhydratedStudents.length > 0) {
                console.log(`[REPORTS] ${unhydratedStudents.length} aluno(s) não encontrado(s) por matrícula. Tentando fallback por UID...`);
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const uidRefs = unhydratedStudents.map((s: any) => db.collection("users").doc(s.uid));
                try {
                    const uidDocs = await db.getAll(...uidRefs);
                    uidDocs.forEach((doc, idx) => {
                        if (doc.exists) {
                            const userData = doc.data();
                            const student = unhydratedStudents[idx];
                            // Atualizar nome e email se disponíveis, mas preservar matrícula original
                            student.name = resolveStudentDisplayName({
                                candidates: [userData?.name, student.name],
                                matricula: student.matricula || userData?.matricula
                            });
                            student.email = userData?.email || student.email;
                            // UID já está correto (veio do classes.students)
                            console.log(`[REPORTS] Fallback UID: aluno ${student.matricula} hidratado via UID ${student.uid}`);
                        }
                    });
                } catch (uidError) {
                    console.error(`[REPORTS] Erro no fallback por UID:`, uidError);
                }
            }

            // SAFETY NET: Restaurar nomes originais de classes.students caso a hidratação
            // tenha sobrescrito com valor vazio/nulo (ex: doc users com name ausente)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            students.forEach((s: any) => {
                if (s.matricula && originalNames.has(s.matricula)) {
                    s.name = resolveStudentDisplayName({
                        candidates: [s.name, originalNames.get(s.matricula)],
                        matricula: s.matricula
                    });
                    console.log(`[REPORTS] Safety net: nome restaurado para aluno ${s.matricula} a partir do classes.students`);
                }
            });

            // AUTH FALLBACK: Para alunos com nomes ainda genéricos, consultar Firebase Auth
            // Isso cobre casos onde o nome está no Auth (Google/email) mas não no Firestore
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const studentsWithGenericNames = (students as any[]).filter((s: any) => s.uid && isGenericStudentName(s.name));
            if (studentsWithGenericNames.length > 0) {
                console.log(`[REPORTS] ${studentsWithGenericNames.length} aluno(s) com nome genérico. Consultando Firebase Auth...`);
                for (const student of studentsWithGenericNames) {
                    try {
                        const authUser = await auth.getUser(student.uid);
                        if (authUser.displayName && !isGenericStudentName(authUser.displayName)) {
                            student.name = authUser.displayName;
                            console.log(`[REPORTS] Auth fallback: nome resolvido para ${student.matricula}: "${authUser.displayName}"`);
                        } else if (authUser.email) {
                            // Usar a parte local do email como último recurso antes do genérico
                            const emailName = authUser.email.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, c => c.toUpperCase());
                            if (!isGenericStudentName(emailName)) {
                                student.name = emailName;
                                console.log(`[REPORTS] Auth email fallback: nome resolvido para ${student.matricula}: "${emailName}"`);
                            }
                        }
                    } catch {
                        // Usuário não encontrado no Auth, manter nome atual
                    }
                }
            }
        }

        const totalClassesConfigured = classData?.totalClasses || 0;

        // 3. Fetch Sessions com tratamento de índice ausente
        console.log(`[REPORTS] Buscando sessões da turma...`);
        let sessions = [];
        try {
            sessions = await AnalyticsService.getSessionsForClass(classId, period);
            console.log(`[REPORTS] ${sessions.length} sessões encontradas`);
        } catch (error) {
            const errorCode = typeof error === "object" && error && "code" in error ? error.code : undefined;
            const errorMessage = typeof error === "object" && error && "message" in error ? String(error.message) : "";

            if (errorCode === 9 || errorMessage.includes("FAILED_PRECONDITION")) {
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

        // 4a. Resolver identidades das sessões ANTES de calcular estatísticas
        // Corrige UIDs desatualizados em classes.students garantindo matching correto no calculateClassStats
        console.log(`[REPORTS] Construindo diretório de identidades...`);
        const resolvedStudentDirectory = new Map<string, ResolvedPresentStudent>();

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        students.forEach((student: any) => {
            registerResolvedStudent(resolvedStudentDirectory, {
                uid: student.uid,
                matricula: student.matricula,
                name: student.name
            });
        });

        const closedSessionsWithAttendance = sessions.filter(s =>
            s.status === "CLOSED" && Array.isArray(s.presentStudents) && s.presentStudents.length > 0
        );

        const unresolvedSessionIdentifiers = Array.from(
            new Set(
                closedSessionsWithAttendance.flatMap(session =>
                    (session.presentStudents || [])
                        .map(identifier => normalizeIdentifier(identifier))
                        .filter((identifier): identifier is string => Boolean(identifier))
                )
            )
        ).filter(identifier => !resolvedStudentDirectory.has(identifier));

        if (unresolvedSessionIdentifiers.length > 0) {
            console.log(`[REPORTS] ${unresolvedSessionIdentifiers.length} identificador(es) de sessão não encontrado(s) na turma – resolvendo em users...`);

            const USER_BATCH_SIZE = 100;
            for (let i = 0; i < unresolvedSessionIdentifiers.length; i += USER_BATCH_SIZE) {
                const batch = unresolvedSessionIdentifiers.slice(i, i + USER_BATCH_SIZE);
                const refs = batch.map(identifier => db.collection("users").doc(identifier));

                try {
                    const docs = await db.getAll(...refs);
                    docs.forEach(doc => {
                        if (!doc.exists) return;
                        const userData = doc.data();
                        registerResolvedStudent(resolvedStudentDirectory, {
                            uid: doc.id,
                            matricula: userData?.matricula,
                            name: userData?.name
                        });
                    });
                } catch (resolutionError) {
                    console.error(`[REPORTS] Erro ao resolver identificadores de sessão:`, resolutionError);
                }
            }

            // Corrigir UIDs dos alunos da turma com base na resolução
            // Garante que calculateClassStats faça o matching correto com session.presentStudents
            unresolvedSessionIdentifiers.forEach(identifier => {
                const resolved = resolvedStudentDirectory.get(identifier);
                if (!resolved || !resolved.matricula || resolved.matricula === "N/A") return;

                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const student = (students as any[]).find((s: any) => s.matricula === resolved.matricula);
                if (student && student.uid !== identifier) {
                    console.log(`[REPORTS] UID corrigido para aluno ${resolved.matricula}: "${student.uid || "vazio"}" → "${identifier}"`);
                    student.uid = identifier;
                    // Atualizar diretório com o UID corrigido para consistência no exportSessions
                    registerResolvedStudent(resolvedStudentDirectory, {
                        uid: identifier,
                        matricula: student.matricula,
                        name: student.name
                    });
                }
            });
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

        // 6. Construir exportSessions
        // resolvedStudentDirectory e closedSessionsWithAttendance foram construídos na seção 4a
        // antes de calculateClassStats para garantir UIDs corretos nas estatísticas.
        console.log(`[REPORTS] Verificando inconsistências...`);

        const exportSessions = closedSessionsWithAttendance
            .sort((a, b) => a.date.getTime() - b.date.getTime())
            .map(s => {
                const uniquePresentStudents = Array.from(
                    new Set(
                        (s.presentStudents || [])
                            .map(identifier => normalizeIdentifier(identifier))
                            .filter((identifier): identifier is string => Boolean(identifier))
                    )
                );

                const resolvedPresentStudents = uniquePresentStudents.map(identifier => {
                    const resolvedStudent = resolvedStudentDirectory.get(identifier);

                    return {
                        id: resolvedStudent?.id || identifier,
                        name: resolveStudentDisplayName({
                            candidates: [resolvedStudent?.name],
                            matricula: resolvedStudent?.matricula,
                            neutralFallback: "Aluno não identificado"
                        }),
                        matricula: resolvedStudent?.matricula || identifier
                    };
                });

                return {
                    id: s.id,
                    date: s.date.toISOString(),
                    presentStudents: uniquePresentStudents,
                    presentCount: uniquePresentStudents.length,
                    resolvedPresentStudents
                };
            });
        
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
            className: classData?.name || "Turma",
            studentStats,
            classOverview,
            activities,
            exportSessions,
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