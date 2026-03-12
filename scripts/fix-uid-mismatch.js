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
 * Corrige inconsistências de UID entre alunos matriculados e presenças registradas
 * Mapeia alunos por matrícula para garantir consistência
 */
async function fixUidMismatch(classId) {
    console.log(`🔧 Corrigindo inconsistências de UID para turma: ${classId}`);
    console.log('='.repeat(60));
    
    try {
        // 1. Buscar dados da turma
        console.log('\n📋 1. Buscando dados da turma...');
        const classDoc = await db.collection('classes').doc(classId).get();
        
        if (!classDoc.exists) {
            console.log('❌ Turma não encontrada');
            return;
        }
        
        const classData = classDoc.data();
        const classStudents = classData.students || [];
        
        console.log(`👥 Alunos matriculados: ${classStudents.length}`);
        
        // Criar mapas de referência cruzada
        const studentByMatricula = new Map();
        const studentByUid = new Map();
        
        classStudents.forEach(student => {
            if (student.matricula) studentByMatricula.set(student.matricula, student);
            if (student.uid) studentByUid.set(student.uid, student);
        });
        
        // 2. Buscar todas as sessões
        console.log('\n📅 2. Buscando sessões da turma...');
        const sessionsSnapshot = await db.collection('sessions')
            .where('classId', '==', classId)
            .get();
            
        const sessions = sessionsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            presentStudents: doc.data().presentStudents || []
        }));
        
        console.log(`📊 Total de sessões: ${sessions.length}`);
        
        // 3. Analisar inconsistências
        console.log('\n🔍 3. Analisando inconsistências...');
        
        let totalCorrections = 0;
        let sessionCorrections = 0;
        
        for (const session of sessions) {
            console.log(`\n📋 Sessão ${session.id}:`);
            console.log(`   Status: ${session.status}`);
            console.log(`   Alunos presentes: ${session.presentStudents.length}`);
            
            if (session.status !== 'CLOSED' || session.presentStudents.length === 0) {
                console.log(`   ⏭️  Pulando - sessão não fechada ou sem presenças`);
                continue;
            }
            
            const correctionsNeeded = [];
            const validPresentStudents = [];
            
            for (const studentId of session.presentStudents) {
                let studentFound = null;
                let foundBy = '';
                
                // Tentar encontrar por UID primeiro
                if (studentByUid.has(studentId)) {
                    studentFound = studentByUid.get(studentId);
                    foundBy = 'UID';
                } else {
                    // Tentar encontrar por matrícula (se for matrícula)
                    const possibleMatricula = studentId.toString();
                    if (studentByMatricula.has(possibleMatricula)) {
                        studentFound = studentByMatricula.get(possibleMatricula);
                        foundBy = 'MATRICULA';
                    }
                }
                
                if (studentFound) {
                    console.log(`   ✅ Aluno encontrado: ${studentFound.name} (${studentFound.matricula}) via ${foundBy}`);
                    
                    // Se encontrou por matrícula mas o ID na sessão é diferente, precisa corrigir
                    if (foundBy === 'MATRICULA' && studentFound.uid !== studentId) {
                        correctionsNeeded.push({
                            oldId: studentId,
                            newId: studentFound.uid,
                            student: studentFound,
                            reason: 'UID_MISMATCH'
                        });
                    }
                    
                    validPresentStudents.push(studentFound.uid || studentFound.matricula);
                } else {
                    console.log(`   ❌ Aluno não encontrado: ${studentId}`);
                    correctionsNeeded.push({
                        oldId: studentId,
                        newId: null,
                        student: null,
                        reason: 'STUDENT_NOT_FOUND'
                    });
                }
            }
            
            // Aplicar correções se necessário
            if (correctionsNeeded.length > 0) {
                console.log(`   🔧 Correções necessárias: ${correctionsNeeded.length}`);
                
                const validStudents = correctionsNeeded
                    .filter(corr => corr.newId !== null)
                    .map(corr => corr.newId);
                
                if (validStudents.length > 0) {
                    try {
                        // Atualizar sessão com UIDs corretos
                        await db.collection('sessions').doc(session.id).update({
                            presentStudents: validStudents,
                            correctedAt: admin.firestore.FieldValue.serverTimestamp(),
                            correctionReason: 'UID_MISMATCH_FIX'
                        });
                        
                        console.log(`   ✅ Sessão atualizada com ${validStudents.length} UIDs corretos`);
                        sessionCorrections++;
                        totalCorrections += validStudents.length;
                        
                    } catch (error) {
                        console.error(`   ❌ Erro ao atualizar sessão:`, error.message);
                    }
                }
            } else {
                console.log(`   ✅ Nenhuma correção necessária`);
            }
        }
        
        // 4. Buscar registros de presença para correção
        console.log('\n✅ 4. Verificando registros de presença...');
        const attendanceSnapshot = await db.collection('attendance')
            .where('classId', '==', classId)
            .get();
            
        console.log(`📊 Total de registros de presença: ${attendanceSnapshot.size}`);
        
        let attendanceCorrections = 0;
        
        for (const doc of attendanceSnapshot.docs) {
            const attendance = doc.data();
            const studentId = attendance.studentId;
            
            // Verificar se o aluno existe na turma
            if (!studentByUid.has(studentId) && !studentByMatricula.has(studentId)) {
                console.log(`   ⚠️  Registro de presença com aluno desconhecido: ${studentId}`);
                
                // Tentar encontrar por nome ou outro campo
                const possibleStudent = classStudents.find(s => 
                    s.name === attendance.studentName || 
                    s.matricula === attendance.studentMatricula
                );
                
                if (possibleStudent) {
                    try {
                        // Atualizar registro com UID correto
                        await db.collection('attendance').doc(doc.id).update({
                            studentId: possibleStudent.uid,
                            correctedAt: admin.firestore.FieldValue.serverTimestamp(),
                            correctionReason: 'UID_MISMATCH_ATTENDANCE'
                        });
                        
                        console.log(`   ✅ Registro atualizado: ${possibleStudent.name} (${possibleStudent.matricula})`);
                        attendanceCorrections++;
                        
                    } catch (error) {
                        console.error(`   ❌ Erro ao atualizar registro:`, error.message);
                    }
                } else {
                    console.log(`   ❌ Aluno não encontrado na turma: ${attendance.studentName || studentId}`);
                }
            }
        }
        
        // 5. Gerar relatório final
        console.log('\n' + '='.repeat(60));
        console.log('📊 RELATÓRIO DE CORREÇÃO');
        console.log('='.repeat(60));
        console.log(`✅ Correções em sessões: ${sessionCorrections}`);
        console.log(`✅ Correções em registros: ${attendanceCorrections}`);
        console.log(`✅ Total de correções: ${totalCorrections + attendanceCorrections}`);
        
        // 6. Salvar log de correção
        const correctionLog = {
            classId: classId,
            className: classData.name,
            timestamp: new Date(),
            type: 'uid_mismatch_fix',
            summary: {
                sessionCorrections,
                attendanceCorrections,
                totalCorrections: totalCorrections + attendanceCorrections
            },
            studentsInClass: classStudents.length,
            sessionsProcessed: sessions.length,
            attendanceRecordsProcessed: attendanceSnapshot.size
        };
        
        try {
            await db.collection('correction_logs').add(correctionLog);
            console.log('\n📝 Log de correção salvo com sucesso');
        } catch (error) {
            console.error('❌ Erro ao salvar log:', error.message);
        }
        
        console.log('\n🏁 Correção de UID concluída');
        
    } catch (error) {
        console.error('\n❌ ERRO durante a correção:', error);
        console.error('Stack:', error.stack);
        throw error;
    }
}

// Executar se chamado diretamente
if (require.main === module) {
    const classId = process.argv[2];
    if (!classId) {
        console.log('❌ Uso: node fix-uid-mismatch.js <classId>');
        console.log('   Exemplo: node fix-uid-mismatch.js k9LsQqRtZDOM3cGeuFqB');
        process.exit(1);
    }
    
    fixUidMismatch(classId).then(() => {
        console.log('\n✅ Correção concluída com sucesso!');
        process.exit(0);
    }).catch(error => {
        console.error('\n❌ Erro fatal:', error);
        process.exit(1);
    });
}

module.exports = { fixUidMismatch };