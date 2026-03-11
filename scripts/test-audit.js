
const { createRequire } = require('module');
const path = require('path');
const fs = require('fs');

// Mock implementation of generateAttendanceReport to test logic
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
    lines.push(`Data da Aula: ${session.createdAt.toISOString()}`);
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
            const timestamp = record.timestamp.toISOString();
            const isOfficiallyPresent = session.presentStudents.includes(record.studentId);
            const status = isOfficiallyPresent ? "CONFIRMADO" : "DIVERGENTE (Não computado)";
            
            lines.push(`${pad(record.studentMatricula || "N/A", 10)} | ${pad(record.studentName || "Desconhecido", 30)} | ${pad(timestamp, 16)} | ${pad(status, 20)} | ${record.ip || "N/A"}`);
        });
    }
    
    lines.push("------------------------------------------------------------------");
    lines.push(`Total de Registros no Telão: ${attendanceRecords.length}`);
    lines.push(`Total Oficialmente Computado: ${session.presentStudents.length}`);
    lines.push("==================================================================");
    lines.push("");
    lines.push("FIM DO RELATÓRIO");

    return lines.join('\n');
}

function pad(str, len) {
    return (str || "").substring(0, len).padEnd(len, ' ');
}

async function testAudit() {
    console.log("Testing Audit Report Generation...");

    const session = {
        id: "test-session-id",
        createdAt: new Date(),
        status: "CLOSED",
        presentStudents: ["student1", "student2"]
    };

    const classData = {
        name: "Test Class",
        className: "Test Class"
    };

    const teacherData = {
        name: "Test Teacher",
        email: "teacher@test.com"
    };

    const attendanceRecords = [
        {
            studentId: "student1",
            studentName: "Student One",
            studentMatricula: "12345",
            timestamp: new Date(),
            ip: "127.0.0.1"
        },
        {
            studentId: "student3", // Not in presentStudents
            studentName: "Student Three",
            studentMatricula: "67890",
            timestamp: new Date(),
            ip: "127.0.0.1"
        }
    ];

    try {
        const report = generateAttendanceReport(session, classData, teacherData, attendanceRecords);
        console.log("Report generated successfully:");
        console.log(report);
        
        // Test file writing
        const filename = `test_audit_${Date.now()}.txt`;
        const dir = path.join(process.cwd(), 'auditoria');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir);
        
        fs.writeFileSync(path.join(dir, filename), report);
        console.log(`Report saved to ${path.join(dir, filename)}`);

    } catch (error) {
        console.error("Error generating report:", error);
    }
}

testAudit();
