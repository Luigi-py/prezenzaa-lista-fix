const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// Initialize Firebase Admin (Standalone for script)
const serviceAccountPath = path.join(__dirname, '../prezenzaa-vlista-firebase-adminsdk-fbsvc-598ec046d2.json');

if (!fs.existsSync(serviceAccountPath)) {
    console.error("Service Account file not found at:", serviceAccountPath);
    process.exit(1);
}

const serviceAccount = require(serviceAccountPath);

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

const db = admin.firestore();

/**
 * Sincroniza dados de presença entre sessões e coleção attendance
 * Corrige problemas onde sessões foram fechadas mas não há registros de presença
 */
async function syncAttendanceData(classId) {
    console.log(`🔄 Iniciando sincronização de presenças para turma: ${classId}`);
    console.log('='.repeat(60));
    
    try {
        // 1. Buscar todas as sessões da turma
        console.log('\n📅 1. Buscando sessões da turma...');
        const sessionsSnapshot = await db.collection('sessions')
            .where('classId', '==', classId)
            .get();
            
        console.log(`📊 Total de sessões encontradas: ${sessionsSnapshot.size}`);
        
        if (sessionsSnapshot.empty) {
            console.log('⚠️  Nenhuma sessão encontrada para esta turma');
            return;
        }
        
        const sessions = sessionsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            presentStudents: doc.data().presentStudents || []
        }));
        
        // 2. Buscar registros de presença existentes
        console.log('\n✅ 2. Buscando registros de presença existentes...');
        const attendanceSnapshot = await db.collection('attendance')
            .where('classId', '==', classId)
            .get();
            
        const existingAttendance = {};
        attendanceSnapshot.docs.forEach(doc => {
            const data = doc.data();
            const key = `${data.sessionId}_${data.studentId}`;
            existingAttendance[key] = { id: doc.id, ...data };
        });
        
        console.log(`📊 Registros de presença existentes: ${attendanceSnapshot.size}`);
        
        // 3. Buscar dados da turma para obter lista de alunos
        console.log('\n👥 3. Buscando dados da turma...');
        const classDoc = await db.collection('classes').doc(classId).get();
        
        if (!classDoc.exists) {
            console.log('❌ Turma não encontrada');
            return;
        }
        
        const classData = classDoc.data();
        const classStudents = classData.students || [];
        
        console.log(`📊 Alunos matriculados: ${classStudents.length}`);
        
        // 4. Criar mapa de alunos por UID e matrícula
        const studentMap = new Map();
        classStudents.forEach(student => {
            if (student.uid) studentMap.set(student.uid, student);
            if (student.matricula) studentMap.set(student.matricula, student);
        });
        
        // 5. Processar cada sessão
        console.log('\n🔧 4. Processando sessões...');
        let createdCount = 0;
        let updatedCount = 0;
        let skippedCount = 0;
        
        for (const session of sessions) {
            console.log(`\n📋 Processando sessão ${session.id}:`);
            console.log(`   Status: ${session.status}`);
            console.log(`   Alunos presentes na sessão: ${session.presentStudents.length}`);
            
            if (session.status !== 'CLOSED') {
                console.log(`   ⏭️  Pulando - sessão não está fechada`);
                skippedCount++;
                continue;
            }
            
            if (session.presentStudents.length === 0) {
                console.log(`   ⚠️  Atenção: Sessão fechada mas nenhum aluno presente`);
                skippedCount++;
                continue;
            }
            
            // Processar cada aluno presente
            for (const studentId of session.presentStudents) {
                const key = `${session.id}_${studentId}`;
                
                if (existingAttendance[key]) {
                    console.log(`   ✅ Presença já existe para aluno ${studentId}`);
                    updatedCount++;
                    continue;
                }
                
                // Obter dados do aluno
                const student = studentMap.get(studentId);
                if (!student) {
                    console.log(`   ⚠️  Aluno ${studentId} não encontrado na turma`);
                    continue;
                }
                
                try {
                    // Criar registro de presença
                    const attendanceData = {
                        sessionId: session.id,
                        classId: classId,
                        studentId: studentId,
                        studentName: student.name,
                        studentMatricula: student.matricula,
                        timestamp: session.createdAt || admin.firestore.FieldValue.serverTimestamp(),
                        status: 'PRESENT',
                        synced: true, // Marcar como sincronizado
                        syncedAt: admin.firestore.FieldValue.serverTimestamp()
                    };
                    
                    await db.collection('attendance').add(attendanceData);
                    console.log(`   ➕ Presença criada para ${student.name} (${student.matricula})`);
                    createdCount++;
                    
                } catch (error) {
                    console.error(`   ❌ Erro ao criar presença para ${studentId}:`, error.message);
                }
            }
        }
        
        // 6. Verificar e corrigir sessões com dados inconsistentes
        console.log('\n🔍 5. Verificando consistência dos dados...');
        
        for (const session of sessions) {
            if (session.status !== 'CLOSED') continue;
            
            // Buscar registros de presença para esta sessão
            const sessionAttendanceSnapshot = await db.collection('attendance')
                .where('sessionId', '==', session.id)
                .get();
                
            const attendanceCount = sessionAttendanceSnapshot.size;
            const sessionCount = session.presentStudents.length;
            
            if (attendanceCount !== sessionCount) {
                console.log(`⚠️  Inconsistência detectada na sessão ${session.id}:`);
                console.log(`   Sessão indica ${sessionCount} alunos presentes`);
                console.log(`   Registros de presença: ${attendanceCount}`);
                
                // Adicionar alunos faltantes
                const attendanceStudentIds = sessionAttendanceSnapshot.docs.map(doc => doc.data().studentId);
                const missingStudents = session.presentStudents.filter(id => !attendanceStudentIds.includes(id));
                
                for (const studentId of missingStudents) {
                    const student = studentMap.get(studentId);
                    if (student) {
                        try {
                            await db.collection('attendance').add({
                                sessionId: session.id,
                                classId: classId,
                                studentId: studentId,
                                studentName: student.name,
                                studentMatricula: student.matricula,
                                timestamp: session.createdAt || admin.firestore.FieldValue.serverTimestamp(),
                                status: 'PRESENT',
                                synced: true,
                                syncedAt: admin.firestore.FieldValue.serverTimestamp()
                            });
                            console.log(`   ➕ Presença adicionada para ${student.name}`);
                            createdCount++;
                        } catch (error) {
                            console.error(`   ❌ Erro ao adicionar presença:`, error.message);
                        }
                    }
                }
            }
        }
        
        // 7. Resumo da sincronização
        console.log('\n' + '='.repeat(60));
        console.log('✅ SINCRONIZAÇÃO CONCLUÍDA');
        console.log(`📊 Total de registros criados: ${createdCount}`);
        console.log(`🔄 Total de registros atualizados: ${updatedCount}`);
        console.log(`⏭️  Total de registros pulados: ${skippedCount}`);
        
        // 8. Gerar relatório de auditoria
        const auditReport = {
            classId: classId,
            className: classData.name,
            timestamp: new Date(),
            summary: {
                totalSessions: sessions.length,
                closedSessions: sessions.filter(s => s.status === 'CLOSED').length,
                createdRecords: createdCount,
                updatedRecords: updatedCount,
                skippedRecords: skippedCount
            },
            details: {
                sessionsProcessed: sessions.map(s => ({
                    id: s.id,
                    status: s.status,
                    presentStudents: s.presentStudents.length,
                    hasAttendanceRecords: existingAttendance.hasOwnProperty(s.id)
                }))
            }
        };
        
        // Salvar relatório de auditoria
        try {
            await db.collection('audit_logs').add({
                type: 'attendance_sync',
                classId: classId,
                data: auditReport,
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });
            console.log('\n📝 Relatório de auditoria salvo com sucesso');
        } catch (error) {
            console.error('❌ Erro ao salvar relatório de auditoria:', error.message);
        }
        
        console.log('\n🏁 Processo de sincronização finalizado');
        
    } catch (error) {
        console.error('\n❌ ERRO durante a sincronização:', error);
        console.error('Stack:', error.stack);
        throw error;
    }
}

// Executar se chamado diretamente
if (require.main === module) {
    const classId = process.argv[2];
    if (!classId) {
        console.log('❌ Uso: node fix-attendance-sync.js <classId>');
        console.log('   Exemplo: node fix-attendance-sync.js k9LsQqRtZDOM3cGeuFqB');
        process.exit(1);
    }
    
    syncAttendanceData(classId).then(() => {
        console.log('\n✅ Sincronização concluída com sucesso!');
        process.exit(0);
    }).catch(error => {
        console.error('\n❌ Erro fatal:', error);
        process.exit(1);
    });
}

module.exports = { syncAttendanceData };