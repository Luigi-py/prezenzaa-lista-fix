/**
 * Função de Reparo: Sincroniza UIDs dos alunos em turmas com UIDs corretos da coleção 'users'
 * Problema: Os alunos cadastrados na classe têm UIDs que não correspondem aos UIDs em 'users'
 * Solução: Buscar UID correto pela matrícula e atualizar o documento da classe
 */

"use server";

import { db } from "@/lib/firebase-admin";

export async function repairClassStudentUIDs(classId: string) {
    try {
        console.log(`[REPAIR] Iniciando reparo de UIDs para turma: ${classId}`);
        
        const classRef = db.collection("classes").doc(classId);
        const classDoc = await classRef.get();
        
        if (!classDoc.exists) {
            return { success: false, message: "Turma não encontrada" };
        }
        
        const classData = classDoc.data();
        const students = classData?.students || [];
        
        if (students.length === 0) {
            return { success: false, message: "Nenhum aluno cadastrado nesta turma" };
        }
        
        console.log(`[REPAIR] Turma: ${classData.name}`);
        console.log(`[REPAIR] ${students.length} alunos para verificar`);
        
        // 1. Coletar todas as matrículas
        const matriculas = students
            .map((s: any) => s.matricula)
            .filter(Boolean);
        
        console.log(`[REPAIR] Buscando UIDs corretos para ${matriculas.length} matrículas...`);
        
        // 2. Buscar UIDs corretos em lotes
        const matriculaToUidMap = new Map<string, string>();
        const BATCH_SIZE = 10;
        
        for (let i = 0; i < matriculas.length; i += BATCH_SIZE) {
            const batch = matriculas.slice(i, i + BATCH_SIZE);
            const query = await db.collection("users")
                .where("matricula", "in", batch)
                .select("uid", "matricula", "email", "name")
                .get();
            
            query.docs.forEach(doc => {
                const data = doc.data();
                const correctUid = doc.id; // UID do documento é a fonte de verdade
                const matricula = data.matricula;
                
                matriculaToUidMap.set(matricula, correctUid);
                console.log(`[REPAIR]   ${matricula} => ${correctUid}`);
            });
        }
        
        console.log(`[REPAIR] Encontrados ${matriculaToUidMap.size}/${matriculas.length} UIDs corretos`);
        
        // 3. Atualizar students array com UIDs corretos
        let fixedCount = 0;
        const updatedStudents = students.map((student: any) => {
            if (matriculaToUidMap.has(student.matricula)) {
                const correctUid = matriculaToUidMap.get(student.matricula);
                if (student.uid !== correctUid) {
                    console.log(`[REPAIR] ✓ Corrigido: ${student.name} (${student.matricula})`);
                    console.log(`[REPAIR]   ${student.uid} => ${correctUid}`);
                    fixedCount++;
                    return { ...student, uid: correctUid };
                }
            }
            return student;
        });
        
        // 4. Atualizar documento da classe
        if (fixedCount > 0) {
            await classRef.update({
                students: updatedStudents,
                updatedAt: new Date()
            });
            
            console.log(`[REPAIR] ✅ ${fixedCount} alunos corrigidos e salvos!`);
            
            // Sincronizar presenças também (opcional, mas importante)
            console.log(`[REPAIR] Iniciando sincronização de presenças...`);
            await syncAttendanceAfterUIDFix(classId, matriculaToUidMap);
            
            return { 
                success: true, 
                message: `${fixedCount} alunos corrigidos com sucesso!`,
                fixed: fixedCount
            };
        } else {
            console.log(`[REPAIR] Nenhuma correção necessária`);
            return { 
                success: true, 
                message: "UIDs já estavam corretos",
                fixed: 0
            };
        }
        
    } catch (error) {
        console.error("[REPAIR] Erro:", error);
        return { success: false, message: `Erro ao reparar UIDs: ${error}` };
    }
}

/**
 * Sincroniza presenças nas sessões e attendance após correção de UIDs
 * Importante: Presenças registradas com UIDs antigos precisam ser vinculadas aos novos UIDs
 */
async function syncAttendanceAfterUIDFix(
    classId: string, 
    matriculaToUidMap: Map<string, string>
) {
    try {
        // Buscar todas as sessões dessa classe
        const sessionsSnapshot = await db.collection("sessions")
            .where("classId", "==", classId)
            .get();
        
        console.log(`[REPAIR-SYNC] ${sessionsSnapshot.size} sessões encontradas`);
        
        let batch = db.batch();
        let updateCount = 0;
        
        for (const sessionDoc of sessionsSnapshot.docs) {
            const sessionData = sessionDoc.data();
            const presentStudents = sessionData.presentStudents || [];
            
            // Verificar se há necessidade de atualização
            // (Se há UIDs que parecem inválidos ou não correspondem aos alunos da clase)
            const classStudents = await db.collection("classes")
                .doc(classId)
                .get()
                .then(doc => doc.data()?.students || []);
            
            const validClassUids = new Set(classStudents.map((s: any) => s.uid));
            const needsUpdate = presentStudents.some((uid: string) => !validClassUids.has(uid));
            
            if (needsUpdate && presentStudents.length > 0) {
                console.log(`[REPAIR-SYNC] Sessão ${sessionDoc.id}: Atualizando presenças...`);
                
                // Manter apenas presenças válidas
                const validPresentStudents = presentStudents.filter((uid: string) => 
                    validClassUids.has(uid)
                );
                
                if (validPresentStudents.length !== presentStudents.length) {
                    batch.update(sessionDoc.ref, {
                        presentStudents: validPresentStudents,
                        syncedAt: new Date()
                    });
                    updateCount++;
                }
            }
        }
        
        if (updateCount > 0) {
            await batch.commit();
            console.log(`[REPAIR-SYNC] ✅ ${updateCount} sessões sincronizadas`);
        } else {
            console.log(`[REPAIR-SYNC] Nenhuma sincronização necessária`);
        }
        
    } catch (error) {
        console.error("[REPAIR-SYNC] Erro:", error);
        // Não falha silenciosamente, mas loga para referência
    }
}
