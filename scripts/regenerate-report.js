
const { createRequire } = require('module');
const path = require('path');
const fs = require('fs');

const admin = require('firebase-admin');

// Initialize Firebase Admin (Inline)
let serviceAccount;
try {
  serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_KEY
    ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY)
    : require('../prezenzaa-vlista-firebase-adminsdk-fbsvc-598ec046d2.json');
} catch (e) {
  console.error("Could not load service account key:", e.message);
  process.exit(1);
}

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: `https://${serviceAccount.project_id}-default-rtdb.firebaseio.com`
  });
}

const db = admin.firestore();

function pad(str, len) {
    return (str || "").substring(0, len).padEnd(len, ' ');
}

function generateAttendanceReport(session, classData, teacherData, attendanceRecords) {
    const lines = [];
    const now = new Date();
    
    // Header
    lines.push("==================================================================");
    lines.push("                RELATÓRIO DE AUDITORIA DE PRESENÇA                ");
    lines.push("==================================================================");
    lines.push(`Data do Relatório: ${now.toLocaleString('pt-BR')}`);
    lines.push("");
    lines.push("DADOS DA AULA:");
    lines.push(`Disciplina: ${classData.name || classData.className}`);
    lines.push(`Professor: ${teacherData.name} (${teacherData.email})`);
    
    // Handle Timestamp or Date
    const sessionDate = session.createdAt && session.createdAt.toDate ? session.createdAt.toDate() : new Date(session.createdAt);
    lines.push(`Data da Aula: ${sessionDate.toLocaleDateString('pt-BR')}`);
    lines.push(`Início: ${sessionDate.toLocaleTimeString('pt-BR')}`);
    lines.push(`Término (Fechamento): ${now.toLocaleTimeString('pt-BR')}`);
    lines.push(`ID da Sessão: ${session.id}`);
    lines.push(`Status Final: ${session.status}`);
    lines.push("==================================================================");
    lines.push("");
    lines.push("LISTAGEM DE ALUNOS PRESENTES (TELÃO):");
    lines.push("------------------------------------------------------------------");
    lines.push("Matrícula | Nome | Horário Registro | Status | ID Dispositivo (IP)");
    lines.push("------------------------------------------------------------------");

    if (attendanceRecords.length === 0) {
        lines.push("Nenhum registro de presença encontrado no sistema para esta sessão.");
    } else {
        attendanceRecords.forEach((record) => {
            const timestamp = record.timestamp && record.timestamp.toDate ? record.timestamp.toDate().toLocaleTimeString('pt-BR') : "N/A";
            const isOfficiallyPresent = session.presentStudents.includes(record.studentId);
            const status = isOfficiallyPresent ? "CONFIRMADO" : "DIVERGENTE (Não computado)";
            
            lines.push(`${pad(record.studentMatricula || "N/A", 10)} | ${pad(record.studentName || "Desconhecido", 30)} | ${pad(timestamp, 16)} | ${pad(status, 20)} | ${record.ip || "N/A"}`);
        });
    }
    
    lines.push("------------------------------------------------------------------");
    lines.push(`Total de Registros no Telão: ${attendanceRecords.length}`);
    lines.push(`Total Oficialmente Computado: ${session.presentStudents ? session.presentStudents.length : 0}`);
    lines.push("==================================================================");
    lines.push("");
    lines.push("FIM DO RELATÓRIO");

    return lines.join('\n');
}

async function regenerateReport() {
    const sessionId = 'fBvP4QHRLnstiWrGjDfJ';
    console.log(`Regenerating report for session: ${sessionId}`);

    try {
        // 1. Fetch Session
        const sessionDoc = await db.collection('sessions').doc(sessionId).get();
        if (!sessionDoc.exists) {
            console.error("Session not found");
            return;
        }
        const sessionData = sessionDoc.data();
        const session = { id: sessionDoc.id, ...sessionData };

        // 2. Fetch Class
        const classDoc = await db.collection('classes').doc(session.classId).get();
        const classData = classDoc.exists ? classDoc.data() : { name: "Unknown Class" };

        // 3. Fetch Teacher
        let teacherData = { name: "Unknown", email: "N/A" };
        if (classData.teacherId) {
            const teacherDoc = await db.collection('users').doc(classData.teacherId).get();
            if (teacherDoc.exists) teacherData = teacherDoc.data();
        }

        // 4. Fetch Attendance Records
        const attendanceSnapshot = await db.collection('attendance').where('sessionId', '==', sessionId).get();
        const attendanceRecords = [];

        // Build Student Map from Class Data for fast lookup
        const studentsMap = new Map((classData.students || []).map(s => [s.uid, s]));

        for (const doc of attendanceSnapshot.docs) {
            const data = doc.data();
            const studentInfo = studentsMap.get(data.studentId) || { name: "Desconhecido", matricula: "N/A" };
            
            attendanceRecords.push({
                ...data,
                studentName: studentInfo.name,
                studentMatricula: studentInfo.matricula
            });
        }

        // 5. Generate Report
        const reportContent = generateAttendanceReport(session, classData, teacherData, attendanceRecords);
        
        // 6. Save File
        const dir = path.join(process.cwd(), 'auditoria');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        const now = new Date();
        const filename = `${now.toISOString().replace(/[:.]/g, '-').slice(0, 19)}_presenca_telao.txt`;
        const filePath = path.join(dir, filename);
        
        fs.writeFileSync(filePath, reportContent, 'utf8');
        console.log(`[SUCCESS] Report saved to ${filePath}`);

    } catch (error) {
        console.error("Error regenerating report:", error);
    }
}

regenerateReport();
