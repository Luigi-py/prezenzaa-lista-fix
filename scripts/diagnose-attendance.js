/**
 * Script de Diagnóstico de Presenças
 * Verifica:
 * 1. Se as turmas têm alunos cadastrados
 * 2. Se as sessões têm presenças registradas
 * 3. Se há inconsistências de UIDs
 * 4. Se a lógica de cálculo está correta
 */

const fs = require('fs');
const path = require('path');

// Carregar dados do backup
const backupFile = path.join(__dirname, '..', 'backups', 'backup-2026-03-11T21-23-45-955Z.json');

if (!fs.existsSync(backupFile)) {
    console.error('Arquivo de backup não encontrado:', backupFile);
    process.exit(1);
}

console.log('📂 Carregando dados de backup...\n');
const data = JSON.parse(fs.readFileSync(backupFile, 'utf-8'));

const classes = data.classes || [];
const sessions = data.sessions || [];
const users = data.users || [];

console.log(`📊 Estatísticas Gerais:`);
console.log(`   - Turmas: ${classes.length}`);
console.log(`   - Sessões: ${sessions.length}`);
console.log(`   - Usuários: ${users.length}\n`);

// Verificar turmas com alunos
console.log(`🎓 Análise de Turmas:\n`);
classes.forEach((cls, idx) => {
    const studentCount = cls.students?.length || 0;
    const studentIds = cls.studentIds?.length || 0;
    
    console.log(`[${idx + 1}] ${cls.name}`);
    console.log(`    ID: ${cls.id}`);
    console.log(`    Alunos (array): ${studentCount}`);
    console.log(`    Alunos (IDs legacy): ${studentIds}`);
    
    if (studentCount === 0 && studentIds > 0) {
        console.log(`    ⚠️  PROBLEMA: Há ${studentIds} IDs mas 0 alunos no array!`);
    }
    
    // Verificar if students exist with correct fields
    if (cls.students && cls.students.length > 0) {
        const sample = cls.students[0];
        console.log(`    Exemplo de aluno: ${JSON.stringify(sample)}`);
        
        if (!sample.uid || !sample.matricula) {
            console.log(`    ⚠️  AVISO: Aluno sem UID ou matrícula!`);
        }
    }
    console.log('');
});

// Verificar sessões e presenças
console.log(`📋 Análise de Sessões:\n`);
const sessionsByClass = {};
sessions.forEach(session => {
    if (!sessionsByClass[session.classId]) {
        sessionsByClass[session.classId] = [];
    }
    sessionsByClass[session.classId].push(session);
});

Object.entries(sessionsByClass).forEach(([classId, classSessions]) => {
    const cls = classes.find(c => c.id === classId);
    const clsName = cls?.name || 'TURMA DESCONHECIDA';
    const studentCount = cls?.students?.length || 0;
    
    console.log(`${clsName}:`);
    console.log(`  - Total de sessões: ${classSessions.length}`);
    
    let totalPresents = 0;
    let cancelledCount = 0;
    
    classSessions.forEach(s => {
        const presentCount = s.presentStudents?.length || 0;
        totalPresents += presentCount;
        
        if (s.status === 'CANCELLED' || s.status === 'VOID') {
            cancelledCount++;
        }
    });
    
    console.log(`  - Presenças registradas: ${totalPresents}`);
    console.log(`  - Sessões canceladas: ${cancelledCount}`);
    console.log(`  - Alunos cadastrados: ${studentCount}`);
    
    if (studentCount > 0 && classSessions.length > 0) {
        const expectedTotal = studentCount * classSessions.length;
        const occupancyRate = Math.round((totalPresents / expectedTotal) * 100);
        console.log(`  - Taxa de ocupação: ${totalPresents}/${expectedTotal} (${occupancyRate}%)`);
    }
    console.log('');
});

// Verificar inconsistências de UID
console.log(`🔍 Análise de Inconsistências de UID:\n`);
classes.forEach(cls => {
    if (cls.students && cls.students.length > 0) {
        const uidsInClass = cls.students.map(s => s.uid).filter(Boolean);
        const matriculasInClass = cls.students.map(s => s.matricula);
        
        // Verificar UIDs em 'users'
        const validUids = new Set();
        users.forEach(u => {
            if (u.uid && matriculasInClass.includes(u.matricula)) {
                validUids.add(u.uid);
            }
        });
        
        const mismatches = uidsInClass.filter(uid => !validUids.has(uid));
        
        if (mismatches.length > 0) {
            console.log(`⚠️  ${cls.name}:`);
            console.log(`   UIDs inválidos encontrados: ${mismatches.length}/${uidsInClass.length}`);
            mismatches.slice(0, 3).forEach(uid => {
                console.log(`   - ${uid}`);
            });
            console.log('');
        }
    }
});

console.log(`\n✅ Diagnóstico concluído!`);
