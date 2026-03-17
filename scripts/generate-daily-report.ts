
import * as admin from 'firebase-admin';
import * as fs from 'fs';
import * as path from 'path';
import * as nodemailer from 'nodemailer';
import { writeDual } from '../src/lib/dual-logger';
import { maskForLog } from '../src/lib/pii-sanitizer';

// Initialize Firebase Admin (Inline)
let serviceAccount;
try {
  serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_KEY
    ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY)
    : require('../prezenzaa-vlista-firebase-adminsdk-fbsvc-598ec046d2.json');
} catch (e: any) {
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

// Configuration — All sensitive values MUST come from environment variables
const TARGET_EMAIL = process.env.REPORT_TARGET_EMAIL;
if (!TARGET_EMAIL) {
    console.error("REPORT_TARGET_EMAIL environment variable is required.");
    process.exit(1);
}
const SMTP_CONFIG = {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
};
if (!SMTP_CONFIG.host || !SMTP_CONFIG.user || !SMTP_CONFIG.pass) {
    console.error("SMTP_HOST, SMTP_USER, and SMTP_PASS environment variables are required.");
    process.exit(1);
}

async function generateDailyReport() {
    console.log(`[${new Date().toISOString()}] Starting Daily Report Generation (Enhanced)...`);

    try {
        const now = new Date();
        const startOfDay = new Date(now);
        startOfDay.setHours(0,0,0,0);
        
        console.log(`Querying sessions since: ${startOfDay.toISOString()}`);

        const sessionsSnapshot = await db.collection('sessions')
            .where('createdAt', '>=', startOfDay)
            .get();

        if (sessionsSnapshot.empty) {
            console.log("No sessions found for today.");
            return;
        }

        console.log(`Found ${sessionsSnapshot.size} sessions.`);

        let reportBody = `RELATÓRIO DIÁRIO DE PRESENÇA E AUSÊNCIA - ${now.toLocaleDateString('pt-BR')}\n\n`;
        let phoneListContent = `LISTA DE TELEFONES (PRESENTES) - ${now.toLocaleDateString('pt-BR')}\nNome | Telefone | Matrícula\n-----------------------------------\n`;
        
        const allStudentsMap = new Map(); // uid -> { name, phone, matricula }

        for (const doc of sessionsSnapshot.docs) {
            const session = doc.data();
            const sessionId = doc.id;
            
            // Fetch Class Details (Name & Enrolled Students)
            let className = "Desconhecida";
            let enrolledStudents: any[] = [];
            
            if (session.classId) {
                const classDoc = await db.collection('classes').doc(session.classId).get();
                if (classDoc.exists) {
                    const data = classDoc.data();
                    className = data?.className || data?.name || "Desconhecida";
                    enrolledStudents = data?.students || [];
                }
            }

            // Create a Map of Matricula -> Student Data from Class Roster (Source of Truth for Names)
            const classRosterMap = new Map();
            enrolledStudents.forEach(s => {
                if (s.matricula) {
                    classRosterMap.set(s.matricula, s);
                }
            });

            reportBody += `\n==================================================\n`;
            reportBody += `TURMA: ${className}\n`;
            reportBody += `Horário: ${session.createdAt.toDate().toLocaleTimeString('pt-BR')}\n`;
            reportBody += `Status: ${session.status}\n`;
            reportBody += `Total Matriculados: ${enrolledStudents.length}\n`;
            reportBody += `==================================================\n`;

            // Fetch Attendance
            const attendanceSnapshot = await db.collection('attendance')
                .where('sessionId', '==', sessionId)
                .get();

            const presentMatriculas = new Set<string>();

            // --- LIST PRESENT STUDENTS ---
            reportBody += `\n[ALUNOS PRESENTES (${attendanceSnapshot.size})]\n`;
            
            if (attendanceSnapshot.empty) {
                reportBody += "Nenhuma presença registrada.\n";
            } else {
                for (const attDoc of attendanceSnapshot.docs) {
                    const att = attDoc.data();
                    const studentId = att.studentId;
                    
                    // Fetch Student Details
                    // Priority 1: Check Class Roster Map (if we have matricula from user doc)
                    // Priority 2: User Doc
                    
                    let studentName = "Desconhecido";
                    let studentMatricula = "N/A";
                    let studentPhone = "N/A";

                    // We need to fetch the user doc first to get the matricula to lookup in class roster
                    const userDoc = await db.collection('users').doc(studentId).get();
                    
                    if (userDoc.exists) {
                        const uData = userDoc.data();
                        studentMatricula = uData?.matricula || "N/A";
                        studentPhone = uData?.phone || "N/A";
                        
                        // Try to find better name in Class Roster
                        if (classRosterMap.has(studentMatricula)) {
                            studentName = classRosterMap.get(studentMatricula).name;
                        } else {
                            // Fallback to User Doc Name
                            studentName = uData?.name || "Desconhecido";
                        }
                    } else {
                         // Fallback if user doc missing (should not happen)
                         studentName = "Usuário Excluído?";
                    }
                    
                    if (studentMatricula !== "N/A") {
                        presentMatriculas.add(studentMatricula);
                    }

                    // Cache for phone list
                    allStudentsMap.set(studentId, { name: studentName, phone: studentPhone, matricula: studentMatricula });

                    const time = att.timestamp ? att.timestamp.toDate().toLocaleTimeString('pt-BR') : "N/A";
                    reportBody += `[${time}] ${studentName} (${studentMatricula})\n`;
                }
            }

            // --- LIST ABSENT STUDENTS ---
            reportBody += `\n[ALUNOS AUSENTES]\n`;
            let absentCount = 0;
            
            enrolledStudents.forEach(student => {
                if (!presentMatriculas.has(student.matricula)) {
                    reportBody += `- ${student.name} (${student.matricula})\n`;
                    absentCount++;
                }
            });

            if (absentCount === 0 && enrolledStudents.length > 0) {
                reportBody += "Todos presentes!\n";
            } else if (enrolledStudents.length === 0) {
                reportBody += "Nenhum aluno matriculado nesta turma.\n";
            }
            
            reportBody += `\nTotal Ausentes: ${absentCount}\n`;
        }

        // Generate Phone List File Content (Only present students as per original logic, or all?)
        // User asked for "lista de nomes e telefones tambem dos alunos".
        // Usually refers to those present or contact tracing. Let's keep it to those we encountered (Present).
        allStudentsMap.forEach((student) => {
            phoneListContent += `${student.name} | ${student.phone} | ${student.matricula}\n`;
        });

        // Save Phone List (dual: local.* = raw PII, regular = sanitized for git)
        writeDual({ filename: 'lista_telefones_v2.txt', isReport: true }, phoneListContent);
        console.log(`Phone list saved (local + sanitized).`);

        // Save Report to File (dual: local.* = raw PII, regular = sanitized for git)
        writeDual({ filename: 'relatorio_diario_completo.txt', isReport: true }, reportBody);
        console.log(`Report saved (local + sanitized).`);

        // Send Email
        console.log("Sending email...");
        const transporter = nodemailer.createTransport({
            host: SMTP_CONFIG.host,
            port: SMTP_CONFIG.port,
            secure: false,
            auth: { user: SMTP_CONFIG.user, pass: SMTP_CONFIG.pass },
            tls: { rejectUnauthorized: false }
        });

        await transporter.sendMail({
            from: '"Prezenzaa System" <contato@prezenzaa.com.br>',
            to: TARGET_EMAIL,
            subject: `Relatório Completo de Presença - ${now.toLocaleDateString('pt-BR')}`,
            text: reportBody,
            attachments: [
                {
                    filename: 'lista_telefones.txt', // Keep original name in email attachment
                    content: phoneListContent
                },
                {
                    filename: 'relatorio_completo.txt',
                    content: reportBody
                }
            ]
        });

        console.log("Email sent successfully.");

    } catch (error: any) {
        console.error("Error generating daily report:", error);
        fs.writeFileSync('local.daily_report_error.log', `Error: ${error.message}\nStack: ${error.stack}`);
    }
}

generateDailyReport();
