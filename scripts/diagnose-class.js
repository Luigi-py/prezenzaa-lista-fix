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

async function diagnoseClass(classId) {
    console.log(`🔍 Iniciando diagnóstico completo da turma: ${classId}`);
    console.log('='.repeat(60));
    
    try {
        // 1. Verificar dados básicos da turma
        console.log('\n📋 1. DADOS BÁSICOS DA TURMA');
        const classDoc = await db.collection('classes').doc(classId).get();
        
        if (!classDoc.exists) {
            console.log('❌ ERRO: Turma não encontrada!');
            return;
        }
        
        const classData = classDoc.data();
        console.log(`✅ Turma encontrada: ${classData.name || 'N/A'}`);
        console.log(`👨‍🏫 Professor ID: ${classData.teacherId || 'N/A'}`);
        console.log(`📊 Total de aulas configuradas: ${classData.totalClasses || 0}`);
        console.log(`👥 Alunos matriculados: ${classData.students?.length || 0}`);
        
        if (!classData.students || classData.students.length === 0) {
            console.log('⚠️  AVISO: Nenhum aluno matriculado na turma!');
        }
        
        // 2. Verificar sessões da turma
        console.log('\n📅 2. SESSÕES DA TURMA');
        let sessionsSnapshot;
        try {
            sessionsSnapshot = await db.collection('sessions')
                .where('classId', '==', classId)
                .orderBy('createdAt', 'desc')
                .get();
        } catch (error) {
            if (error.code === 9 || error.message?.includes('FAILED_PRECONDITION')) {
                console.log('⚠️  ÍNDICE AUSENTE: Consulta com ordenação falhou. Tentando sem ordenação...');
                sessionsSnapshot = await db.collection('sessions')
                    .where('classId', '==', classId)
                    .get();
                console.log(`✅ Consulta sem ordenação bem-sucedida: ${sessionsSnapshot.size} sessões encontradas`);
            } else {
                throw error;
            }
        }
            
        console.log(`📊 Total de sessões: ${sessionsSnapshot.size}`);
        
        if (sessionsSnapshot.empty) {
            console.log('⚠️  AVISO: Nenhuma sessão encontrada para esta turma!');
        } else {
            const sessions = sessionsSnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                createdAt: doc.data().createdAt?.toDate?.() || doc.data().createdAt
            }));
            
            // Analisar status das sessões
            const statusCount = {};
            sessions.forEach(session => {
                const status = session.status || 'UNKNOWN';
                statusCount[status] = (statusCount[status] || 0) + 1;
            });
            
            console.log('📈 Status das sessões:');
            Object.entries(statusCount).forEach(([status, count]) => {
                console.log(`   ${status}: ${count} sessões`);
            });
            
            // Verificar últimas 5 sessões
            console.log('\n📋 Últimas 5 sessões:');
            sessions.slice(0, 5).forEach(session => {
                const date = session.createdAt?.toLocaleString?.() || session.createdAt;
                console.log(`   ${date} - Status: ${session.status} - Alunos: ${session.presentStudents?.length || 0}`);
            });
        }
        
        // 3. Verificar registros de presença
        console.log('\n✅ 3. REGISTROS DE PRESENÇA');
        const attendanceSnapshot = await db.collection('attendance')
            .where('classId', '==', classId)
            .get();
            
        console.log(`📊 Total de registros de presença: ${attendanceSnapshot.size}`);
        
        if (attendanceSnapshot.empty) {
            console.log('⚠️  AVISO: Nenhum registro de presença encontrado!');
        } else {
            // Analisar registros por sessão
            const attendanceBySession = {};
            attendanceSnapshot.docs.forEach(doc => {
                const data = doc.data();
                const sessionId = data.sessionId;
                if (!attendanceBySession[sessionId]) {
                    attendanceBySession[sessionId] = [];
                }
                attendanceBySession[sessionId].push(data);
            });
            
            console.log(`📋 Presenças por sessão:`);
            Object.entries(attendanceBySession).forEach(([sessionId, records]) => {
                console.log(`   Sessão ${sessionId}: ${records.length} registros`);
            });
            
            // Verificar inconsistências
            const sessionIds = sessionsSnapshot.docs.map(doc => doc.id);
            const sessionsWithAttendance = Object.keys(attendanceBySession);
            const sessionsWithoutAttendance = sessionIds.filter(id => !sessionsWithAttendance.includes(id));
            
            if (sessionsWithoutAttendance.length > 0) {
                console.log(`⚠️  AVISO: ${sessionsWithoutAttendance.length} sessões sem registros de presença!`);
                sessionsWithoutAttendance.forEach(id => console.log(`   - ${id}`));
            }
        }
        
        // 4. Verificar integridade dos dados
        console.log('\n🔍 4. INTEGRIDADE DOS DADOS');
        
        // Verificar alunos órfãos (sem UID válido)
        const orphanedStudents = classData.students?.filter(student => 
            !student.uid || student.uid.startsWith('temp-') || student.uid === 'undefined'
        ) || [];
        
        if (orphanedStudents.length > 0) {
            console.log(`⚠️  AVISO: ${orphanedStudents.length} alunos com UID inválido ou temporário:`);
            orphanedStudents.forEach(student => {
                console.log(`   - ${student.name} (${student.matricula}): UID ${student.uid}`);
            });
        }
        
        // Verificar duplicatas de matrícula
        const matriculas = classData.students?.map(s => s.matricula) || [];
        const duplicates = matriculas.filter((matricula, index) => matriculas.indexOf(matricula) !== index);
        
        if (duplicates.length > 0) {
            console.log(`❌ ERRO: Matrículas duplicadas encontradas: ${duplicates.join(', ')}`);
        }
        
        // 5. Testar cálculo de estatísticas
        console.log('\n📊 5. TESTE DE CÁLCULO DE ESTATÍSTICAS');
        
        if (classData.students && sessionsSnapshot.size > 0) {
            const validSessions = sessionsSnapshot.docs
                .map(doc => ({ 
                    id: doc.id, 
                    ...doc.data(),
                    createdAt: doc.data().createdAt?.toDate?.() || new Date(doc.data().createdAt)
                }))
                .filter(s => s.status !== 'CANCELLED' && s.status !== 'VOID');
            
            console.log(`📅 Sessões válidas para cálculo: ${validSessions.length}`);
            
            classData.students.forEach(student => {
                const presentCount = validSessions.filter(session => 
                    session.presentStudents?.includes(student.uid) || 
                    session.presentStudents?.includes(student.matricula)
                ).length;
                
                const percentage = validSessions.length > 0 
                    ? Math.round((presentCount / validSessions.length) * 100) 
                    : 0;
                
                console.log(`   ${student.name}: ${presentCount}/${validSessions.length} (${percentage}%)`);
            });
        }
        
        // 6. Verificar permissões e índices
        console.log('\n🔐 6. VERIFICAÇÃO DE PERMISSÕES');
        
        try {
            // Testar leitura de dados sensíveis
            const testSession = sessionsSnapshot.docs[0];
            if (testSession) {
                const sessionData = testSession.data();
                console.log(`✅ Acesso à sessão ${testSession.id}: OK`);
                console.log(`   Status: ${sessionData.status}`);
                console.log(`   Alunos presentes: ${sessionData.presentStudents?.length || 0}`);
            }
        } catch (error) {
            console.log(`❌ ERRO de permissão: ${error.message}`);
        }
        
        console.log('\n' + '='.repeat(60));
        console.log('✅ Diagnóstico concluído!');
        
        // Resumo dos problemas encontrados
        const issues = [];
        if (!classData.students || classData.students.length === 0) issues.push('Turma sem alunos');
        if (sessionsSnapshot.empty) issues.push('Turma sem sessões');
        if (attendanceSnapshot.empty) issues.push('Sem registros de presença');
        if (orphanedStudents.length > 0) issues.push('Alunos com UID inválido');
        if (duplicates.length > 0) issues.push('Matrículas duplicadas');
        if (sessionsWithoutAttendance.length > sessionsSnapshot.size * 0.5) issues.push('Muitas sessões sem presenças');
        
        if (issues.length > 0) {
            console.log('\n🚨 PROBLEMAS IDENTIFICADOS:');
            issues.forEach(issue => console.log(`   - ${issue}`));
        } else {
            console.log('\n✅ Nenhum problema crítico identificado!');
        }
        
    } catch (error) {
        console.error('\n❌ ERRO durante o diagnóstico:', error);
        console.error('Stack:', error.stack);
    }
}

// Executar diagnóstico se chamado diretamente
if (require.main === module) {
    const classId = process.argv[2];
    if (!classId) {
        console.log('❌ Uso: node diagnose-class.js <classId>');
        console.log('   Exemplo: node diagnose-class.js k9LsQqRtZDOM3cGeuFqB');
        process.exit(1);
    }
    
    diagnoseClass(classId).then(() => {
        console.log('\n🏁 Diagnóstico finalizado.');
        process.exit(0);
    }).catch(error => {
        console.error('❌ Erro fatal:', error);
        process.exit(1);
    });
}

module.exports = { diagnoseClass };