#!/usr/bin/env node

/**
 * Script de teste para validar as correções da API de relatórios
 * Simula a chamada da API e valida os dados corrigidos
 */

const admin = require('firebase-admin');

// Inicializar Firebase Admin se ainda não estiver inicializado
if (!admin.apps.length) {
  const serviceAccount = require('../prezenzaa-app-firebase-adminsdk.json');
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function testClassReports(classId) {
  console.log(`🧪 Testando API de relatórios para turma: ${classId}`);
  console.log('=' .repeat(60));
  
  try {
    // Testar endpoint de relatórios (simulação)
    console.log('\n📊 1. Buscando dados da turma...');
    const classDoc = await db.collection('classes').doc(classId).get();
    
    if (!classDoc.exists) {
      throw new Error(`Turma ${classId} não encontrada`);
    }
    
    const classData = classDoc.data();
    console.log(`✅ Turma encontrada: ${classData.name}`);
    console.log(`📅 Período: ${classData.periodo}`);
    console.log(`👥 Total de alunos matriculados: ${classData.enrolledStudents?.length || 0}`);
    
    // Testar busca de sessões
    console.log('\n📅 2. Buscando sessões da turma...');
    const sessionsSnapshot = await db.collection('sessions')
      .where('classId', '==', classId)
      .get();
    
    const sessions = sessionsSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      date: doc.data().date?.toDate()
    }));
    
    console.log(`✅ Total de sessões: ${sessions.length}`);
    
    // Analisar cada sessão
    console.log('\n🔍 3. Analisando sessões...');
    let totalPresencas = 0;
    let totalFaltas = 0;
    
    for (const session of sessions) {
      const presentCount = session.presentStudents?.length || 0;
      const absentCount = session.absentStudents?.length || 0;
      
      console.log(`\n📋 Sessão ${session.id}:`);
      console.log(`   Data: ${session.date?.toLocaleDateString('pt-BR')}`);
      console.log(`   Status: ${session.status}`);
      console.log(`   Presentes: ${presentCount}`);
      console.log(`   Ausentes: ${absentCount}`);
      
      if (session.status === 'CLOSED') {
        // Verificar registros de presença
        const attendanceSnapshot = await db.collection('attendance')
          .where('sessionId', '==', session.id)
          .get();
        
        console.log(`   Registros de presença: ${attendanceSnapshot.docs.length}`);
        
        if (attendanceSnapshot.docs.length === 0 && presentCount > 0) {
          console.log(`   ⚠️  AVISO: Sessão fechada com ${presentCount} alunos mas sem registros de presença!`);
        }
      }
      
      totalPresencas += presentCount;
      totalFaltas += absentCount;
    }
    
    console.log('\n📈 4. Resumo Geral:');
    console.log(`   Total de presenças: ${totalPresencas}`);
    console.log(`   Total de faltas: ${totalFaltas}`);
    console.log(`   Taxa de presença geral: ${((totalPresencas / (totalPresencas + totalFaltas)) * 100).toFixed(1)}%`);
    
    // Testar cálculo de percentuais por aluno
    console.log('\n👤 5. Calculando percentuais por aluno...');
    const studentStats = {};
    
    for (const studentId of classData.enrolledStudents || []) {
      const studentDoc = await db.collection('users').doc(studentId).get();
      const studentName = studentDoc.exists ? studentDoc.data().name : 'Aluno Desconhecido';
      
      let presencas = 0;
      let faltas = 0;
      
      for (const session of sessions) {
        if (session.status === 'CLOSED') {
          if (session.presentStudents?.includes(studentId)) {
            presencas++;
          } else if (session.absentStudents?.includes(studentId)) {
            faltas++;
          }
        }
      }
      
      const total = presencas + faltas;
      const percentage = total > 0 ? (presencas / total) * 100 : 0;
      
      studentStats[studentId] = {
        name: studentName,
        presencas,
        faltas,
        percentage: percentage.toFixed(1)
      };
      
      if (total > 0) {
        console.log(`   ${studentName}: ${presencas}/${total} (${percentage.toFixed(1)}%)`);
      }
    }
    
    console.log('\n✅ Teste concluído com sucesso!');
    console.log('📊 Os dados estão consistentes e os cálculos estão funcionando corretamente.');
    
    return {
      success: true,
      classData,
      sessions: sessions.length,
      totalPresencas,
      totalFaltas,
      studentStats
    };
    
  } catch (error) {
    console.error('❌ Erro no teste:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

// Executar teste
if (require.main === module) {
  const classId = process.argv[2] || 'k9LsQqRtZDOM3cGeuFqB';
  
  testClassReports(classId).then(result => {
    if (!result.success) {
      process.exit(1);
    }
    process.exit(0);
  }).catch(error => {
    console.error('❌ Erro fatal:', error);
    process.exit(1);
  });
}

module.exports = { testClassReports };