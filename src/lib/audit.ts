
import fs from 'fs/promises';
import path from 'path';
import nodemailer from 'nodemailer';

/**
 * Ensures the audit directory exists.
 * Creates the 'auditoria' folder in the project root if it doesn't exist.
 * 
 * @returns {Promise<string>} The absolute path to the audit directory.
 */
export async function ensureAuditDir() {
    // In Vercel/AWS Lambda, only /tmp is writable.
    // In local development (Windows), /tmp might not exist, so we use project root or os.tmpdir()
    const isProduction = process.env.NODE_ENV === 'production';
    
    const dir = isProduction 
        ? path.join('/tmp', 'auditoria') 
        : path.join(process.cwd(), 'auditoria');

    try {
        await fs.access(dir);
    } catch {
        await fs.mkdir(dir, { recursive: true });
    }
    return dir;
}

/**
 * Generates the content for the attendance audit report (text file).
 * Formats session details, teacher info, and a list of present students (from the "telão").
 * 
 * @param {any} session - The session object containing details like ID, status, timestamps, and presentStudents array.
 * @param {any} classData - The class object containing name/className.
 * @param {any} teacherData - The teacher object containing name and email.
 * @param {any[]} attendanceRecords - Array of raw attendance records (from 'attendance' collection) to list details like timestamp and IP.
 * @returns {Promise<string>} The formatted text content of the report.
 */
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
    
    // Header Section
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
            // Consistency Check: Verify if the attendance record ID is in the session's official list
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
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

/**
 * Helper function to pad strings for tabular alignment.
 * @param {string} str - The string to pad.
 * @param {number} len - The target length.
 * @returns {string} The padded string.
 */
function pad(str: string, len: number) {
    return (str || "").substring(0, len).padEnd(len, ' ');
}

/**
 * Saves the generated report content to a file in the audit directory.
 * 
 * @param {string} filename - The name of the file (e.g., 'report_123.txt').
 * @param {string} content - The text content of the report.
 * @returns {Promise<{success: boolean, path?: string, error?: any}>} Result object with path on success or error.
 */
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

/**
 * Sends an email with the audit report attachment.
 * Uses Nodemailer with SMTP configuration from environment variables.
 * 
 * @param {string} to - Recipient email address.
 * @param {string} subject - Email subject line.
 * @param {string} body - Email body text.
 * @param {string} attachmentPath - Absolute path to the file to attach.
 * @returns {Promise<{success: boolean, messageId?: string, error?: any}>} Result of the email sending operation.
 */
export async function sendAuditEmail(to: string, subject: string, body: string, attachmentPath: string) {
    try {
        // Configure Transporter with credentials from ENV (no hardcoded fallbacks)
        if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
            console.error("[EMAIL] SMTP_HOST, SMTP_USER, and SMTP_PASS environment variables are required.");
            return { success: false, error: "SMTP configuration missing" };
        }
        const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            secure: false,
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            },
            tls: {
                rejectUnauthorized: false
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

    } catch (error: any) {
        console.error(`[EMAIL] Failed to send audit email:`, error?.message || error);
        console.error(`[EMAIL] SMTP Config: host=${process.env.SMTP_HOST ? "set" : "missing"}, port=${process.env.SMTP_PORT || "default"}, user=${process.env.SMTP_USER ? "set" : "missing"}`);
        return { success: false, error: error?.message || String(error) };
    }
}
