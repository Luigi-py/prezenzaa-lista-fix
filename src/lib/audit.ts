
import fs from 'fs/promises';
import path from 'path';
import nodemailer from 'nodemailer';

export async function ensureAuditDir() {
    const dir = path.join(process.cwd(), 'auditoria');
    try {
        await fs.access(dir);
    } catch {
        await fs.mkdir(dir, { recursive: true });
    }
    return dir;
}

export async function generateAttendanceReport(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    session: any, 
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    classData: any, 
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    teacherData: any, 
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    attendanceRecords: any[]
) {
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
    lines.push(`Data da Aula: ${session.createdAt?.toDate ? session.createdAt.toDate().toLocaleDateString('pt-BR') : new Date(session.createdAt).toLocaleDateString('pt-BR')}`);
    lines.push(`Início: ${session.createdAt?.toDate ? session.createdAt.toDate().toLocaleTimeString('pt-BR') : new Date(session.createdAt).toLocaleTimeString('pt-BR')}`);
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
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        attendanceRecords.forEach((record: any) => {
            const timestamp = record.timestamp?.toDate ? record.timestamp.toDate().toLocaleTimeString('pt-BR') : "N/A";
            // Check if student is in session.presentStudents (consistency check)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const isOfficiallyPresent = session.presentStudents.includes(record.studentId);
            const status = isOfficiallyPresent ? "CONFIRMADO" : "DIVERGENTE (Não computado)";
            
            // We need student details. Attendance record usually has snapshot or we need to fetch user?
            // Ideally we passed enriched records. Assuming caller enriches or we use basic info.
            // Let's assume 'record' has studentName/matricula attached or we rely on 'session.presentStudents' array for names if we can't fetch all users efficiently.
            // But the requirement is "audit", so we should be precise.
            // The caller should pass enriched records.
            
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

function pad(str: string, len: number) {
    return (str || "").substring(0, len).padEnd(len, ' ');
}

export async function saveAuditReport(filename: string, content: string) {
    try {
        const dir = await ensureAuditDir();
        const filePath = path.join(dir, filename);
        await fs.writeFile(filePath, content, 'utf8');
        console.log(`[AUDIT] Report saved to ${filePath}`);
        return { success: true, path: filePath };
    } catch (error) {
        console.error("[AUDIT] Failed to save report:", error);
        return { success: false, error };
    }
}

export async function sendAuditEmail(to: string, subject: string, body: string, attachmentPath: string) {
    try {
        // Configure Transporter with provided credentials
        const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || "smtpi.prezenzaa.com.br",
            port: Number(process.env.SMTP_PORT) || 587,
            secure: false, // true for 465, false for other ports
            auth: {
                user: process.env.SMTP_USER || "contato@prezenzaa.com.br",
                pass: process.env.SMTP_PASS || "Isabelly@2016"
            },
            tls: {
                rejectUnauthorized: false // Helps with self-signed certs if any
            }
        });

        // Send Email
        const info = await transporter.sendMail({
            from: '"Prezenzaa Audit" <contato@prezenzaa.com.br>',
            to: to,
            subject: subject,
            text: body,
            attachments: [
                {
                    filename: path.basename(attachmentPath),
                    path: attachmentPath
                }
            ]
        });

        console.log(`[EMAIL] Audit report sent: ${info.messageId}`);
        return { success: true, messageId: info.messageId };

    } catch (error) {
        console.error("[EMAIL] Failed to send audit email:", error);
        return { success: false, error };
    }
}
