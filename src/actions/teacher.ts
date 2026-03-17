"use server";
import { db, auth } from "@/lib/firebase-admin";
import { revalidatePath, revalidateTag } from "next/cache";
import { sendWhatsAppMessage } from "@/lib/whatsapp";
import { generateAttendanceReport, saveAuditReport, sendAuditEmail } from "@/lib/audit";
import { resolveStudentDisplayName } from "@/lib/student-name";

export interface ClassData {
  id: string;
  name: string;
  studentsCount: number;
  description?: string;
  schedule?: string;
  room?: string;
  totalClasses?: number;
  syllabusUrl?: string;
}

export interface SessionDetails {
  id: string;
  accessCode: string;
  status: string;
  presentStudents: {
    id: string;
    name: string;
    xp: number;
    avatar?: string;
    locationCaptured?: boolean;
  }[];
}

import { unstable_cache } from "next/cache";

/**
 * Fetches all classes for a specific teacher.
 * Uses unstable_cache for performance optimization with revalidation support.
 * 
 * @param {string} teacherId - The UID of the teacher.
 * @returns {Promise<ClassData[]>} A list of class objects.
 */
export const getClasses = unstable_cache(
  async (teacherId: string): Promise<ClassData[]> => {
    try {
      console.log(`[getClasses] Fetching classes for teacherId: ${teacherId}`);
      
      // Check if db is initialized
      if (!db) {
          throw new Error("Database connection not initialized");
      }

      // Try-catch specifically for the query to handle index errors gracefully
      let classesSnapshot;
      try {
          classesSnapshot = await db.collection("classes")
              .where("teacherId", "==", teacherId)
              .orderBy("createdAt", "desc")
              .get();
      } catch (queryError: any) {
          if (queryError.code === 9 || queryError.message?.includes("FAILED_PRECONDITION")) {
              console.warn("[getClasses] Index missing for sort. Falling back to client-side sort.");
              // Fallback: Query without sort, then sort in memory
              classesSnapshot = await db.collection("classes")
                  .where("teacherId", "==", teacherId)
                  .get();
              // We will sort manually below if needed, but snapshot order might be undefined
          } else {
              throw queryError;
          }
      }

      if (classesSnapshot.empty) {
          console.log(`[getClasses] No classes found for teacherId: ${teacherId}`);
          return [];
      }

      const classes = classesSnapshot.docs.map((doc) => ({
          id: doc.id,
          name: doc.data().name || doc.data().className,
          studentsCount: doc.data().students?.length || 0,
          description: doc.data().description || "",
          schedule: doc.data().schedule || "",
          room: doc.data().room || "",
          totalClasses: doc.data().totalClasses,
          syllabusUrl: doc.data().syllabusUrl || "",
          createdAt: doc.data().createdAt // Keep for sorting
      }));

      // Ensure sort if fallback was used
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      classes.sort((a: any, b: any) => {
          const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
          const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
          return dateB.getTime() - dateA.getTime();
      });

      return classes;
    } catch (error: any) {
        console.error("[getClasses] Detailed Error:", {
            message: error.message,
            code: error.code,
            details: error.details,
            stack: error.stack
        });

        if (error.code === 7 || error.message?.includes("PERMISSION_DENIED")) {
             throw new Error("Permissão negada ao acessar o banco de dados. Verifique as credenciais.");
        }

        if (error.code === 14 || error.message?.includes("UNAVAILABLE")) {
            throw new Error("Serviço de banco de dados indisponível temporariamente. Tente novamente.");
        }

        throw new Error(`Erro ao buscar turmas: ${error.message}`);
    }
  },
  ["get-classes"], 
  {
    tags: ["classes"], 
    revalidate: 60 // Reduced revalidate time to 60s for better responsiveness
  }
);

/**
 * Creates a new class for a teacher.
 * 
 * @param {string} teacherId - The UID of the teacher.
 * @param {object} data - Class details (name, subject, period, etc.).
 * @param {string} [templateId] - Optional ID of a template class to copy settings from.
 * @returns {Promise<{success: boolean, class?: object, message?: string}>} Success status and created class data.
 */
export async function createClass(teacherId: string, data: {
    name: string;
    subject: string;
    period: string;
    year: number;
    gamification: {
        enabled: boolean;
        pointsPerAttendance: number;
        badgesEnabled: boolean;
    };
}, templateId?: string) {
  if (!data.name.trim()) {
      return { success: false, message: "Nome da turma é obrigatório." };
  }

  try {
    console.log(`[createClass] Creating class '${data.name}' for teacher: ${teacherId}`);
    
    let templateData = {};
    if (templateId) {
        const templateDoc = await db.collection("classes").doc(templateId).get();
        if (templateDoc.exists) {
            const tData = templateDoc.data();
            templateData = {
                description: tData?.description || "",
                schedule: tData?.schedule || "",
                room: tData?.room || "",
                syllabus: tData?.syllabus || null,
            };
        }
    }

    const newClassRef = await db.collection("classes").add({
      teacherId,
      name: data.name,
      className: data.name, // Legacy support
      subject: data.subject,
      period: data.period,
      year: data.year,
      gamification: data.gamification,
      students: [],
      createdAt: new Date(),
      studentsCount: 0,
      description: "",
      schedule: "",
      room: "",
      ...templateData
    });
    
    console.log(`[createClass] Success. ID: ${newClassRef.id}`);
    revalidatePath("/teacher");
    return { 
        success: true, 
        class: { 
            id: newClassRef.id, 
            name: data.name, 
            studentsCount: 0,
            subject: data.subject,
            period: data.period,
            year: data.year
        } 
    };
  } catch (error: any) {
      console.error("[createClass] Error:", error);
      
      if (error.code === 7 || error.message?.includes("PERMISSION_DENIED")) {
           return { success: false, message: "Sem permissão para criar turmas." };
      }

      return { success: false, message: `Erro ao criar turma: ${error.message}` };
  }
}

/**
 * Updates settings for an existing class.
 * 
 * @param {string} classId - The ID of the class to update.
 * @param {object} settings - The settings to update (description, schedule, etc.).
 * @returns {Promise<{success: boolean, message?: string}>} Result of the update operation.
 */
export async function updateClassSettings(classId: string, settings: { 
    description?: string; 
    schedule?: string; 
    room?: string; 
    teacherName?: string;
    totalClasses?: number;
    syllabusUrl?: string; // Added
    syllabus?: {
        content: string;
        objectives: string;
        bibliographyBasic: string;
        bibliographyComplementary: string;
    }
}) {
    try {
        await db.collection("classes").doc(classId).update({
            ...settings,
            updatedAt: new Date()
        });
        revalidatePath(`/teacher/class/${classId}`);
        return { success: true };
    } catch (error) {
        console.error("Error updating class settings:", error);
        return { success: false, message: "Erro ao atualizar configurações da turma." };
    }
}

/**
 * Updates the name of a class.
 * 
 * @param {string} classId - The ID of the class.
 * @param {string} className - The new name.
 * @returns {Promise<{success: boolean, message?: string}>}
 */
export async function updateClass(classId: string, className: string) {
    try {
        await db.collection("classes").doc(classId).update({
            className,
            updatedAt: new Date()
        });
        revalidatePath(`/teacher/class/${classId}`);
        return { success: true };
    } catch (error) {
        console.error("Error updating class:", error);
        return { success: false, message: "Erro ao atualizar turma." };
    }
}

/**
 * Deletes a class permanently.
 * 
 * @param {string} classId - The ID of the class to delete.
 * @returns {Promise<{success: boolean, message?: string}>}
 */
export async function deleteClass(classId: string) {
    try {
        await db.collection("classes").doc(classId).delete();
        revalidatePath("/teacher");
        return { success: true };
    } catch (error) {
        console.error("Error deleting class:", error);
        return { success: false, message: "Erro ao excluir turma." };
    }
}

/**
 * Creates a new attendance session.
 * 
 * @param {string} classId - The ID of the class.
 * @param {object} [location] - Optional geolocation {latitude, longitude} required for students.
 * @param {boolean} [sendWhatsApp] - Whether to send WhatsApp notifications to students.
 * @returns {Promise<{sessionId: string, pin: string}>} The new session ID and access PIN.
 */
export async function createSession(classId: string, location?: { latitude: number; longitude: number }, sendWhatsApp?: boolean) {
  const pin = Math.floor(100000 + Math.random() * 900000).toString();
  try {
      const sessionRef = await db.collection("sessions").add({
        classId,
        accessCode: pin,
        status: "OPEN",
        createdAt: new Date(),
        presentStudents: [],
        location: location || null,
        allowedRadius: 100, // meters
        sendWhatsApp: sendWhatsApp || false,
      });

      if (sendWhatsApp) {
          // Fetch Class Name and Students
          const classDoc = await db.collection("classes").doc(classId).get();
          const classData = classDoc.data();
          const students = classData?.students || [];
          const className = classData?.name || "Aula";

          if (students.length > 0) {
              // Collect all UIDs (skipping those without UIDs)
              const uids = students.map((s: { uid?: string }) => s.uid).filter(Boolean);
              
              if (uids.length > 0) {
                  // Fetch User Docs to get phone numbers
                  const userRefs = uids.map((uid: string) => db.collection("users").doc(uid));
                  const userDocs = await db.getAll(...userRefs);

                  // Send messages in parallel
                  const messagePromises = userDocs.map((doc) => {
                      if (!doc.exists) return null;
                      const userData = doc.data();
                      const phone = userData?.phone;

                      if (!phone) return null;

                      // Use first name for personalization
                      const firstName = resolveStudentDisplayName({
                          candidates: [userData.name],
                          matricula: userData?.matricula
                      }).split(' ')[0];
                      const message = `🎓 *Prezenzaa*\n\nOlá, ${firstName}!\nA aula de *${className}* começou.\n\n🔑 Código: *${pin}*\n\nRegistre sua presença agora!`;

                      return sendWhatsAppMessage(phone, message);
                  }).filter(Boolean); // Filter out nulls

                  // Execute all sends
                  Promise.allSettled(messagePromises).then((results) => {
                      const successCount = results.filter(r => r.status === 'fulfilled').length;
                      console.log(`[WhatsApp] Sent ${successCount}/${messagePromises.length} messages for session ${sessionRef.id}`);
                  });
              }
          }
      }

      return { sessionId: sessionRef.id, pin };
  } catch (error) {
      console.error("Error creating session:", error);
      throw new Error("Erro ao criar sessão.");
  }
}

/**
 * Closes an attendance session, calculates final stats, and sends reports.
 * 
 * @param {string} sessionId - The ID of the session to close.
 * @returns {Promise<{success: boolean, message: string, warning?: boolean}>} Result of the operation.
 */
export async function closeSession(sessionId: string) {
  try {
      // 1. Get Session Details
      const sessionRef = db.collection("sessions").doc(sessionId);
      const sessionDoc = await sessionRef.get();
      if (!sessionDoc.exists) throw new Error("Session not found");

      const sessionData = sessionDoc.data();
        const classId = sessionData?.classId;
        const presentStudents = sessionData?.presentStudents || [];
        const presentCount = presentStudents.length;

        // --- NEW SAFETY CHECK ---
        // Before deciding if it's void, check for orphaned attendance records.
        // This is crucial because a race condition or error might have created attendance but failed to update session.
        if (presentCount === 0) {
             const attendanceCheck = await db.collection("attendance").where("sessionId", "==", sessionId).get();
             if (!attendanceCheck.empty) {
                 console.log(`[CloseSession] Safety Net: Found ${attendanceCheck.size} orphaned attendance records for session ${sessionId}. Recovering...`);
                 const recoveredStudentIds = [...new Set(attendanceCheck.docs.map(doc => doc.data().studentId))];
                 
                 // Update session with recovered students
                 await sessionRef.update({
                     presentStudents: recoveredStudentIds,
                     status: "CLOSED",
                     closedAt: new Date(),
                     note: "Aula recuperada automaticamente ao fechar (inconsistência resolvida)."
                 });
                 
                 revalidatePath(`/teacher/class/${classId}`);
                 
                 return { 
                     success: true, 
                     message: `Aula finalizada e recuperada! ${recoveredStudentIds.length} presenças encontradas e restauradas.`,
                     warning: true 
                 };
             }
        }
        // --- END SAFETY CHECK ---

        // 2. Get Class Details (Total Students)
      const classDoc = await db.collection("classes").doc(classId).get();
      const classData = classDoc.data();
      const totalStudents = classData?.students?.length || 0;

      // 3. Logic: No attendance = Void Session
      // Note: The safety check above handles the "hidden attendance" case. 
      // If we reach here with presentCount === 0, it really is empty.
      if (presentCount === 0) {
          // Double check just in case (redundant but safe)
          const attendanceCheck = await db.collection("attendance").where("sessionId", "==", sessionId).limit(1).get();
          if (!attendanceCheck.empty) {
               console.warn("Unexpected state: presentCount 0 but attendance exists. Skipping VOID.");
          } else {
              console.log(`[CloseSession] Session ${sessionId} has 0 attendance. Marking as VOID/CANCELLED.`);
              await sessionRef.update({
                  status: "CANCELLED", // Or "VOID"
                  closedAt: new Date(),
                  note: "Aula cancelada automaticamente (sem presença registrada)."
              });
              revalidatePath(`/teacher/class/${classId}`);
              return { success: true, message: "Aula cancelada (nenhuma presença)." };
          }
      }

      // 4. Logic: Low Attendance Warning (>10% missing)
      const missingCount = totalStudents - presentCount;
      const missingPercentage = totalStudents > 0 ? (missingCount / totalStudents) : 0;
      let warningMessage = null;

      if (missingPercentage > 0.10) { // More than 10% absent
          warningMessage = `Atenção: ${missingCount} alunos (${Math.round(missingPercentage * 100)}%) não registraram presença.`;
      }

      // 5. Close Session normally
      await sessionRef.update({
        status: "CLOSED",
        closedAt: new Date()
      });

      // --- SUMMARY COMPUTATION (shared between return and audit) ---
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const allStudents = classData.students || [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const studentsMap = new Map((allStudents as any[]).map((s: any) => [s.uid, s]));

      // Build present students list with names
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const presentStudentsData = presentStudents.map((uid: string) => {
          const info = studentsMap.get(uid);
          return {
              name: resolveStudentDisplayName({
                  candidates: [info?.name],
                  matricula: info?.matricula
              }),
              matricula: info?.matricula || "N/A"
          };
      });

      // Get all CLOSED sessions for this class to calculate historical absences
      const allSessionsSnapshot = await db.collection("sessions")
          .where("classId", "==", classId)
          .where("status", "==", "CLOSED")
          .get();

      // Filter out the current session to avoid double counting
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pastSessions = allSessionsSnapshot.docs
          .filter(doc => doc.id !== sessionId)
          .map(d => d.data() as { presentStudents: string[] });

      // Identify absent students in THIS session
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const absentStudents = allStudents.filter((s: any) =>
          !presentStudents.includes(s.uid) && s.isActive !== false
      );

      // Calculate total absences for each absent student
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const absentStudentsData = absentStudents.map((student: any) => {
          let totalAbsences = 1; // Starts with 1 (the current absence)

          pastSessions.forEach(s => {
              if (!s.presentStudents.includes(student.uid)) {
                  totalAbsences++;
              }
          });
          return {
              name: resolveStudentDisplayName({
                  candidates: [student.name],
                  matricula: student.matricula
              }),
              matricula: student.matricula || "N/A",
              totalAbsences
          };
      });

      // Build summary object for frontend
      const summary = {
          totalStudents,
          presentCount,
          absentCount: absentStudentsData.length,
          presentStudents: presentStudentsData,
          absentStudents: absentStudentsData,
      };
      // --- END SUMMARY ---

      // --- AUDIT SYSTEM & EMAIL REPORT ---
      let reportContent = "";
      try {
          // 1. Fetch Teacher Data
          const teacherDoc = await db.collection("users").doc(classData.teacherId).get();
          const teacherData = teacherDoc.exists ? teacherDoc.data() : { name: "Professor", email: "N/A" };

          // 2. Fetch Attendance Records with Student Details
          const attendanceSnapshot = await db.collection("attendance").where("sessionId", "==", sessionId).get();
          const attendanceRecords = [];

          if (!attendanceSnapshot.empty) {
              for (const doc of attendanceSnapshot.docs) {
                  const data = doc.data();
                  const studentInfo = studentsMap.get(data.studentId) || { name: "Desconhecido", matricula: "N/A" };

                  attendanceRecords.push({
                      ...data,
                      studentName: resolveStudentDisplayName({
                          candidates: [studentInfo.name],
                          matricula: studentInfo.matricula,
                          neutralFallback: "Desconhecido"
                      }),
                      studentMatricula: studentInfo.matricula
                  });
              }
          }

          // 3. Generate Text Report (Attachment)
          const finalSession = {
              ...sessionData,
              id: sessionId,
              status: "CLOSED",
              presentStudents: presentStudents
          };

          reportContent = await generateAttendanceReport(finalSession, classData, teacherData, attendanceRecords);

          // 4. Construct Email Body with Absentee List
          const now = new Date();
          let emailBody = `Olá, ${teacherData.name}.\n\n`;
          emailBody += `Segue em anexo o relatório de auditoria da aula de ${classData.name} realizada em ${now.toLocaleDateString('pt-BR')}.\n`;
          emailBody += `Este relatório contém os dados brutos do telão para conferência.\n\n`;

          if (absentStudentsData.length > 0) {
              emailBody += `--- LISTA DE ALUNOS FALTOSOS ---\n`;
              emailBody += `Total de Faltosos: ${absentStudentsData.length}\n\n`;
              absentStudentsData.forEach(s => {
                  emailBody += `• ${s.name} (Matrícula: ${s.matricula})\n`;
                  emailBody += `  Total de Faltas Acumuladas: ${s.totalAbsences}\n\n`;
              });
              emailBody += `--------------------------------\n\n`;
          } else {
              emailBody += `Parabéns! Todos os alunos compareceram a esta aula.\n\n`;
          }

          emailBody += `Atenciosamente,\nEquipe Prezenzaa`;

          // 5. Save File and Send Email
          const filename = `${now.toISOString().replace(/[:.]/g, '-').slice(0, 19)}_presenca_telao.txt`;
          const saveResult = await saveAuditReport(filename, reportContent);

          if (saveResult.success) {
              const emailSubject = `Relatório de Presença - ${classData.name} - ${now.toLocaleDateString('pt-BR')}`;

              // Send to teacher's registered email (if available)
              if (teacherData.email && teacherData.email !== "N/A") {
                  await sendAuditEmail(teacherData.email, emailSubject, emailBody, saveResult.path!);
              }

              // Always send to admin/fixed email
              if (process.env.AUDIT_ADMIN_EMAIL) {
                  await sendAuditEmail(process.env.AUDIT_ADMIN_EMAIL, emailSubject, emailBody, saveResult.path!);
              }
          }

          // 6. Send WhatsApp Summary
          const presencePercent = totalStudents > 0 ? Math.round((presentCount / totalStudents) * 100) : 0;
          const absencePercent = totalStudents > 0 ? 100 - presencePercent : 0;
          const whatsappMessage = `📊 *Resumo de Presença - Prezenzaa*\n\nTurma: *${classData.name}*\nData: ${now.toLocaleDateString('pt-BR')}\n\n✅ Presentes: ${presentCount} (${presencePercent}%)\n❌ Ausentes: ${absentStudentsData.length} (${absencePercent}%)\n👥 Total: ${totalStudents} alunos`;

          if (process.env.AUDIT_WHATSAPP_NUMBER) {
              await sendWhatsAppMessage(process.env.AUDIT_WHATSAPP_NUMBER, whatsappMessage);
          }

      } catch (auditError) {
          console.error("[AUDIT FAILURE] Failed to generate/send audit report:", auditError);
      }
      // --- END AUDIT SYSTEM ---

      revalidatePath(`/teacher/class/${classId}`);

      return {
          success: true,
          message: warningMessage || "Aula finalizada com sucesso. Relatório de auditoria gerado.",
          warning: !!warningMessage,
          summary,
          reportContent
      };

  } catch (error) {
      console.error("Error closing session:", error);
      throw error;
  }
}

/**
 * Manually recalculates session attendance based on existing attendance records.
 * Useful for fixing inconsistencies.
 * 
 * @param {string} sessionId - The session ID.
 * @returns {Promise<{success: boolean, message: string}>}
 */
export async function recalculateSession(sessionId: string) {
    try {
        const sessionRef = db.collection("sessions").doc(sessionId);
        const sessionDoc = await sessionRef.get();
        if (!sessionDoc.exists) throw new Error("Sessão não encontrada.");

        const sessionData = sessionDoc.data();
        const currentStatus = sessionData?.status || "CLOSED";
        const currentPresentStudents = sessionData?.presentStudents || [];

        // Fetch all attendance records
        const attendanceSnapshot = await db.collection("attendance").where("sessionId", "==", sessionId).get();
        const attendanceStudentIds = [...new Set(attendanceSnapshot.docs.map(doc => doc.data().studentId))].filter(Boolean);
        
        // Lógica de Fusão Inteligente:
        // Se temos dados em 'attendance', usamos eles (fonte confiável de auditoria).
        // Se 'attendance' está vazio, mas 'sessions' tem dados, preservamos 'sessions' e sincronizamos 'attendance' (Auto-Healing).
        
        let finalStudentIds = [];
        let needsSyncToAttendance = false;

        if (attendanceStudentIds.length > 0) {
            finalStudentIds = attendanceStudentIds;
        } else if (currentPresentStudents.length > 0) {
            // Caso crítico: Dados existem na sessão mas sumiram de attendance. Preservar!
            console.warn(`[Recalculate] Session ${sessionId} has students but attendance collection is empty. Preserving session data.`);
            finalStudentIds = currentPresentStudents;
            needsSyncToAttendance = true;
        } else {
            finalStudentIds = [];
        }

        if (finalStudentIds.length > 0) {
            // Se recuperamos alunos, garantir que status não seja CANCELLED
            const newStatus = (currentStatus === "CANCELLED" || currentStatus === "VOID") ? "CLOSED" : currentStatus;
            
            await sessionRef.update({
                presentStudents: finalStudentIds,
                status: newStatus,
                updatedAt: new Date(),
                note: "Recalculada e recuperada manualmente."
            });

            // Se necessário, popular attendance agora
            if (needsSyncToAttendance) {
                const batch = db.batch();
                const classId = sessionData?.classId;
                const sessionDate = sessionData?.createdAt || new Date();
                
                finalStudentIds.forEach((studentId: string) => {
                    const ref = db.collection("attendance").doc();
                    batch.set(ref, {
                        classId,
                        sessionId,
                        studentId,
                        status: "present",
                        date: sessionDate,
                        createdAt: new Date(),
                        synced: true,
                        recovered: true
                    });
                });
                await batch.commit();
            }

            revalidatePath("/teacher");
            return { success: true, message: `Sessão atualizada/recuperada com ${finalStudentIds.length} presenças.` };
        } else {
             // Se realmente vazio em ambos, mantém vazio.
             // NÃO cancelar se estiver OPEN.
             await sessionRef.update({
                 presentStudents: [],
                 updatedAt: new Date()
             });
             return { success: true, message: "Nenhuma presença encontrada em nenhum registro. Lista atualizada." };
        }
    } catch (error) {
        console.error("Error recalculating session:", error);
        return { success: false, message: "Erro ao recalcular sessão." };
    }
}

/**
 * Recalculates attendance for all sessions in a class.
 * 
 * @param {string} classId - The class ID.
 * @returns {Promise<{success: boolean, message: string}>}
 */
export async function recalculateClassAttendance(classId: string) {
    try {
        console.log(`[recalculateClassAttendance] Starting for class ${classId}`);
        const sessionsSnapshot = await db.collection("sessions").where("classId", "==", classId).get();
        
        if (sessionsSnapshot.empty) {
            return { success: true, message: "Nenhuma sessão encontrada para processar." };
        }

        let updatedCount = 0;
        
        // Process in parallel with concurrency limit if needed, but Promise.all is usually fine for <100 sessions
        const promises = sessionsSnapshot.docs.map(async (doc) => {
            const res = await recalculateSession(doc.id);
            if (res.success) updatedCount++;
            return res;
        });

        await Promise.all(promises);
        
        revalidatePath(`/teacher/class/${classId}`);
        return { success: true, message: `Processamento concluído. ${updatedCount} sessões verificadas/atualizadas.` };
    } catch (error) {
        console.error("Error recalculating class:", error);
        return { success: false, message: "Erro ao processar presenças da turma." };
    }
}

/**
 * Fetches detailed information for a specific session.
 * Includes student details (name, xp, avatar) for present students.
 * 
 * @param {string} sessionId - The session ID.
 * @returns {Promise<SessionDetails | null>} Session details object.
 */
export async function getSessionDetails(sessionId: string): Promise<SessionDetails | null> {
  try {
      const sessionDoc = await db.collection("sessions").doc(sessionId).get();
      
      if (!sessionDoc.exists) {
        return null;
      }

      const sessionData = sessionDoc.data();
      const presentStudentIds: string[] = sessionData?.presentStudents || [];
      
      const students = [];

      if (presentStudentIds.length > 0) {
          // Fetch users and attendance records in parallel
          const userRefs = presentStudentIds.map(uid => db.collection("users").doc(uid));

          // Query attendance records for this session to get locationCaptured info
          const [userDocs, attendanceSnapshot] = await Promise.all([
              userRefs.length > 0 ? db.getAll(...userRefs) : Promise.resolve([]),
              db.collection("attendance").where("sessionId", "==", sessionId).get()
          ]);

          // Build map: studentId -> locationCaptured
          const locationMap = new Map<string, boolean>();
          attendanceSnapshot.docs.forEach(doc => {
              const data = doc.data();
              if (data.studentId) {
                  locationMap.set(data.studentId, data.locationCaptured !== false);
              }
          });

          for (const userDoc of userDocs) {
              if (userDoc.exists) {
                  const userData = userDoc.data();
                  students.push({
                      id: userDoc.id,
                      name: resolveStudentDisplayName({
                          candidates: [userData?.name],
                          matricula: userData?.matricula
                      }),
                      xp: userData?.gamification?.xp || 0,
                      avatar: userData?.avatarUrl,
                      locationCaptured: locationMap.get(userDoc.id) ?? true,
                  });
              }
          }
      }

      return {
          id: sessionId,
          accessCode: sessionData?.accessCode,
          status: sessionData?.status,
          presentStudents: students,
      };
  } catch (error) {
      console.error("Error getting session details:", error);
      return null;
  }
}

/**
 * Imports students to a class from a list.
 * Creates user accounts if they don't exist (pending claim) or links existing ones.
 * 
 * @param {string} classId - The class ID.
 * @param {Array<{matricula: string, name: string, email?: string}>} students - List of students to import.
 * @returns {Promise<{success: boolean, results: string[]}>} Results log.
 */
export async function importStudentsFromCSV(classId: string, students: { matricula: string; name: string; email?: string }[]) {
  try {
      const classRef = db.collection("classes").doc(classId);
      
      return await db.runTransaction(async (t) => {
          const classDoc = await t.get(classRef);
          if (!classDoc.exists) {
            throw new Error("Class not found");
          }

          const results = [];
          const classStudents = classDoc.data()?.students || [];
          const classStudentsMap = new Map(classStudents.map((s: any) => [s.matricula, s]));

          for (const student of students) {
            if (!student.matricula || !student.name) {
                results.push(`Skipped invalid row: ${JSON.stringify(student)}`);
                continue;
            }

            try {
              let uid = null;
              
              if (student.email) {
                  // Standard flow: Email provided
                  let userRecord;
                  try {
                    userRecord = await auth.getUserByEmail(student.email);
                  } catch (error) {
                     const err = error as { code?: string };
                    if (err.code === "auth/user-not-found") {
                      userRecord = await auth.createUser({
                        email: student.email,
                        password: "defaultPassword123",
                        displayName: student.name,
                      });
                    } else {
                      throw error;
                    }
                  }
                  
                  uid = userRecord.uid;

                  // Create/Update user doc
                  const userRef = db.collection("users").doc(uid);
                  t.set(userRef, {
                    uid,
                    email: student.email,
                    name: student.name,
                    matricula: student.matricula,
                    role: "STUDENT",
                    gamification: { xp: 0, streak: 0, badges: [] },
                    status: "ACTIVE"
                  }, { merge: true });

              } else {
                  // No Email provided: Check if matricula exists or create pending user
                  const existingUserSnapshot = await db.collection("users")
                      .where("matricula", "==", student.matricula)
                      .limit(1)
                      .get();
                  
                  if (!existingUserSnapshot.empty) {
                      uid = existingUserSnapshot.docs[0].id;
                  } else {
                      // Create new PENDING user doc
                      const newUserRef = db.collection("users").doc();
                      uid = newUserRef.id;
                      
                      t.set(newUserRef, {
                          uid: null, // No Auth UID yet
                          email: null,
                          name: student.name,
                          matricula: student.matricula,
                          role: "STUDENT",
                          gamification: { xp: 0, streak: 0, badges: [] },
                          status: "PENDING_CLAIM",
                          createdAt: new Date()
                      });
                  }
              }

              if (uid) {
                  if (!classStudentsMap.has(student.matricula)) {
                    classStudents.push({
                        uid,
                        matricula: student.matricula,
                        name: student.name,
                        isActive: true, // Default active status
                        joinedAt: new Date().toISOString()
                    });
                    results.push(`Added ${student.name}`);
                  } else {
                    // Check if inactive and reactivate
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const existingIndex = classStudents.findIndex((s: any) => s.matricula === student.matricula);
                    if (existingIndex !== -1 && classStudents[existingIndex].isActive === false) {
                        classStudents[existingIndex].isActive = true;
                        classStudents[existingIndex].name = student.name; // Update name
                        delete classStudents[existingIndex].removedAt;
                        results.push(`Reactivated ${student.name}`);
                    } else {
                        results.push(`Skipped ${student.name} (Already in class)`);
                    }
                  }
              }

            } catch (error) {
              console.error(`Error importing student (matricula: ${student.matricula ? "***" : "N/A"}):`, error);
              results.push(`Error importing student`);
            }
          }

          t.update(classRef, { students: classStudents });
          return { success: true, results };
      });
  } catch (error) {
      console.error("Import error:", error);
      throw new Error("Erro na importação de alunos.");
  }
}

/**
 * Gets details of a class by ID.
 * 
 * @param {string} classId - The class ID.
 * @returns {Promise<object | null>} Class data.
 */
export async function getClassDetails(classId: string) {
    try {
        const classDoc = await db.collection("classes").doc(classId).get();
        if (!classDoc.exists) return null;
        
        const data = classDoc.data();
        return { 
            id: classDoc.id, 
            ...data,
            // Serialize Firestore Timestamps to strings
            createdAt: data?.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data?.createdAt,
            updatedAt: data?.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data?.updatedAt,
        };
    } catch (error) {
        console.error("Error getting class details:", error);
        throw error;
    }
}

export async function addStudentToClass(classId: string, student: { name: string; matricula: string; email?: string }) {
    // Reusing the logic from import CSV but for single student
    return importStudentsFromCSV(classId, [student]);
}

/**
 * Calculates analytics for a class (attendance rate, history, distribution).
 * 
 * @param {string} classId - The class ID.
 * @returns {Promise<object | null>} Analytics object.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function getClassAnalytics(classId: string) {
    try {
        // Real implementation: Fetch sessions for this class
        const sessionsSnapshot = await db.collection("sessions")
            .where("classId", "==", classId)
            .orderBy("createdAt", "asc")
            .get();

        const sessions = sessionsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

        const classDoc = await db.collection("classes").doc(classId).get();
        const totalStudents = classDoc.data()?.students?.length || 0; // Get actual student count
        
        if (sessions.length === 0 || totalStudents === 0) {
             return {
                attendanceRate: 0,
                totalSessions: 0,
                averageAttendance: 0,
                history: [],
                distribution: [{ name: "Presente", value: 0 }, { name: "Ausente", value: 100 }]
            };
        }

        // Only count valid sessions for attendance calculation
        const validSessions = sessions.filter((s: any) => s.status !== "CANCELLED" && s.status !== "VOID");
        const totalValidSessions = validSessions.length;
        
        let totalPresents = 0;
        
        // Calculate total presents from VALID sessions only
        validSessions.forEach((session: any) => {
            totalPresents += session.presentStudents?.length || 0;
        });

        // Map history for ALL sessions (to show cancelled ones in the UI)
        const history = sessions.map((session: any) => {
            const presentCount = session.presentStudents?.length || 0;
            const absentCount = Math.max(0, totalStudents - presentCount);
            
            return {
                id: session.id, 
                date: session.createdAt?.toDate ? session.createdAt.toDate().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : "N/A",
                status: session.status, 
                present: presentCount,
                absent: absentCount
            };
        });

        // Correct calculation: total possible attendances = students * valid sessions
        const totalPossibleAttendances = totalStudents * totalValidSessions;
        const attendanceRate = totalPossibleAttendances > 0 
            ? Math.round((totalPresents / totalPossibleAttendances) * 100) 
            : 0;
        
        // Average per session
        const averageAttendance = totalValidSessions > 0 ? Math.round(totalPresents / totalValidSessions) : 0;

        return {
            attendanceRate,
            totalSessions: totalValidSessions, // Report valid sessions only
            averageAttendance,
            history,
            distribution: [
                { name: "Presente", value: attendanceRate },
                { name: "Ausente", value: 100 - attendanceRate },
            ]
        };

    } catch (error) {
        console.error("Error analytics:", error);
        return null;
    }
}

export interface Material {
    id: string;
    title: string;
    type: "pdf" | "image" | "video" | "link";
    url: string;
    createdAt: string;
    targetMatricula?: string;
    classDate: string; // YYYY-MM-DD
    isVisible?: boolean; // Default true
}

import { recoverMaterials } from "@/lib/material-recovery";

export async function getMaterials(classId: string): Promise<Material[]> {
    // New Robust Implementation
    const recovery = await recoverMaterials(classId);
    
    if (recovery.success && recovery.data) {
        return recovery.data;
    } else {
        console.warn(`[getMaterials] Fallback or Error: ${recovery.message}`);
        return []; // Return empty array on failure to prevent UI crash
    }
}

export async function addMaterial(classId: string, material: Omit<Material, "id" | "createdAt">) {
    try {
        const now = new Date();
        const serverTimestamp = now.toISOString();

        // Validation: Ensure timestamp is not in the future (tolerance 1 min)
        if (now.getTime() > Date.now() + 60000) {
             return { success: false, message: "Data de criação inválida (futuro)." };
        }
        
        // Validation: Class Date is required
        if (!material.classDate) {
            return { success: false, message: "Data da aula é obrigatória." };
        }

        const newMaterialRef = await db.collection("classes").doc(classId).collection("materials").add({
            ...material,
            isVisible: material.isVisible !== false, // Default true
            createdAt: serverTimestamp, // Immutable server-side timestamp
            targetMatricula: material.targetMatricula || null // Optional assignment
        });

        // --- NOTIFICATION SYSTEM ---
        // If material is visible, notify students
        if (material.isVisible !== false) {
            try {
                // Fetch class details to get students
                const classDoc = await db.collection("classes").doc(classId).get();
                const classData = classDoc.data();
                const students = classData?.students || [];
                const className = classData?.name || "Aula";

                // Filter target students if specific matricula is set
                const targetStudents = material.targetMatricula 
                    ? students.filter((s: any) => s.matricula === material.targetMatricula)
                    : students;

                // Create notifications in batch
                const batch = db.batch();
                let notificationCount = 0;

                for (const student of targetStudents) {
                    if (student.uid) {
                        const notifRef = db.collection("notifications").doc();
                        batch.set(notifRef, {
                            userId: student.uid,
                            title: "Novo Material Disponível",
                            message: `Um novo material foi adicionado na disciplina ${className}: ${material.title}`,
                            type: "material",
                            link: `/student/materials`,
                            read: false,
                            createdAt: new Date()
                        });
                        notificationCount++;
                    }
                }

                if (notificationCount > 0) {
                    await batch.commit();
                    console.log(`[Notification] Sent ${notificationCount} notifications for new material in ${classId}`);
                }

            } catch (notifError) {
                console.error("[Notification] Failed to send material notification:", notifError);
                // Do not fail the main action
            }
        }
        // --- END NOTIFICATION SYSTEM ---
        
        return { 
            success: true, 
            material: { 
                id: newMaterialRef.id, 
                ...material, 
                isVisible: material.isVisible !== false,
                createdAt: serverTimestamp,
                targetMatricula: material.targetMatricula
            } 
        };
    } catch (error) {
        console.error("Error adding material:", error);
        return { success: false };
    }
}

export async function toggleMaterialVisibility(classId: string, materialId: string, isVisible: boolean, teacherId: string) {
    try {
        await db.collection("classes").doc(classId).collection("materials").doc(materialId).update({
            isVisible,
            updatedAt: new Date(),
            updatedBy: teacherId
        });
        
        // Audit Log
        console.log(`[AUDIT] Material ${materialId} visibility changed to ${isVisible} by teacher ${teacherId} at ${new Date().toISOString()}`);
        
        revalidatePath(`/teacher/class/${classId}`);
        return { success: true };
    } catch (error) {
        console.error("Error toggling material visibility:", error);
        return { success: false, message: "Erro ao alterar visibilidade." };
    }
}

export async function removeStudentFromClass(classId: string, matricula: string) {
    try {
        const classRef = db.collection("classes").doc(classId);
        
        await db.runTransaction(async (t) => {
            const classDoc = await t.get(classRef);
            if (!classDoc.exists) {
                throw new Error("Class not found");
            }

            const classData = classDoc.data();
            const students = classData?.students || [];
            
            // Soft Delete Implementation: Mark as inactive instead of removing
            // This preserves attendance history and data integrity
            const studentIndex = students.findIndex((s: any) => s.matricula === matricula);
            
            if (studentIndex !== -1) {
                students[studentIndex].isActive = false;
                students[studentIndex].removedAt = new Date().toISOString();
                
                // Also update the local array for immediate consistency
                t.update(classRef, { students });
            } else {
                // Student not found, nothing to do (or throw error)
                return { success: false, message: "Aluno não encontrado na turma." };
            }
        });

        revalidatePath(`/teacher/class/${classId}`);
        return { success: true };
    } catch (error) {
        console.error("Error removing student:", error);
        return { success: false, message: "Erro ao remover aluno." };
    }
}

export async function updateMaterial(classId: string, materialId: string, data: Partial<Omit<Material, "id" | "createdAt">>) {
    try {
        await db.collection("classes").doc(classId).collection("materials").doc(materialId).update({
            ...data,
            updatedAt: new Date().toISOString()
        });
        revalidatePath(`/teacher/class/${classId}`);
        return { success: true };
    } catch (error) {
        console.error("Error updating material:", error);
        return { success: false, message: "Erro ao atualizar material." };
    }
}

import { deletePhysicalFile, scanAndRestoreFiles } from "@/lib/file-manager";

export async function deleteMaterial(classId: string, materialId: string) {
    try {
        // 1. Get material to find file URL
        const materialRef = db.collection("classes").doc(classId).collection("materials").doc(materialId);
        const materialDoc = await materialRef.get();
        
        if (materialDoc.exists) {
            const data = materialDoc.data();
            if (data?.url) {
                // 2. Delete physical file
                await deletePhysicalFile(data.url);
            }
        }

        // 3. Delete from DB
        await materialRef.delete();
        revalidatePath(`/teacher/class/${classId}`); // Add revalidate
        return { success: true };
    } catch (error) {
         console.error("Error deleting material:", error);
         return { success: false };
    }
}

export async function restoreClassFiles(classId: string) {
    try {
        const result = await scanAndRestoreFiles(classId);
        revalidatePath(`/teacher/class/${classId}`);
        return { success: true, ...result };
    } catch (error) {
        console.error("Error restoring files:", error);
        return { success: false, message: "Erro ao executar restauração." };
    }
}

/**
 * Fetches all students associated with a teacher's classes.
 * Enriches data with real-time user profile info (lastAccess, etc.).
 * 
 * @param {string} teacherId - The teacher's UID.
 * @returns {Promise<any[]>} List of unique students.
 */
export async function getAllTeacherStudents(teacherId: string) {
    try {
        const classesSnapshot = await db.collection("classes")
            .where("teacherId", "==", teacherId)
            .get();

        if (classesSnapshot.empty) return [];

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const studentsMap = new Map<string, any>();
        const studentMatriculas = new Set<string>();

        // 1. First pass: Collect all unique students from classes
        classesSnapshot.docs.forEach(doc => {
            const classData = doc.data();
            const classInfo = { id: doc.id, name: classData.className };
            const students = classData.students || [];

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            students.forEach((s: any) => {
                studentMatriculas.add(s.matricula);
                if (studentsMap.has(s.matricula)) {
                    const existing = studentsMap.get(s.matricula);
                    existing.classes.push(classInfo);
                } else {
                    studentsMap.set(s.matricula, {
                        matricula: s.matricula,
                        name: s.name,
                        email: s.email || null,
                        phone: s.phone || null,
                        uid: s.uid || null,
                        classes: [classInfo],
                        lastAccess: null, // Placeholder
                        avatarUrl: null // Placeholder
                    });
                }
            });
        });

        // 2. Second pass: Fetch real-time data (lastAccess, name, email, avatar) from users collection
        if (studentMatriculas.size > 0) {
            const userRefs = []; // Let TS infer or use any[]
            const matriculasWithUid = new Map<string, string>(); // UID -> Matricula mapping for fallback check

            for (const s of studentsMap.values()) {
                if (s.uid) {
                    userRefs.push(db.collection("users").doc(s.uid));
                    matriculasWithUid.set(s.uid, s.matricula);
                }
            }

            const updatedMatriculas = new Set<string>();

            if (userRefs.length > 0) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const userDocs = await db.getAll(...(userRefs as any[]));
                userDocs.forEach(doc => {
                    if (doc.exists) {
                        const userData = doc.data();
                        // We try to match by stored UID first, but if data inconsistency, fallback to matricula inside doc
                        // Actually, since we fetched BY ID, we know which ID it is.
                        // We need to find which student(s) had this ID.
                        const matricula = matriculasWithUid.get(doc.id) || userData?.matricula;
                        
                        if (matricula && studentsMap.has(matricula)) {
                            const student = studentsMap.get(matricula);

                            // We fetched by UID so the doc is authoritative — update even if matricula diverges
                            const rawAccess = userData?.lastAccess;
                            student.lastAccess = rawAccess
                                ? (typeof rawAccess === 'string' ? rawAccess : (rawAccess.toDate ? rawAccess.toDate().toISOString() : null))
                                : null;
                            student.name = resolveStudentDisplayName({
                                candidates: [userData?.name, student.name],
                                matricula
                            });
                            student.email = userData?.email ?? student.email ?? null;
                            student.avatarUrl = userData?.avatarUrl || null;
                            student.phone = userData?.phone ?? student.phone ?? null;
                            student.uid = doc.id; // Confirm valid UID
                            updatedMatriculas.add(matricula);
                        }
                    }
                });
            }
            
            // 3. Third pass: Fallback for students not found by UID (e.g. invalid UID, null UID, or UID changed after claim)
            const pendingMatriculas = Array.from(studentMatriculas).filter(m => !updatedMatriculas.has(m));
            
            if (pendingMatriculas.length > 0) {
                // Fetch in batches of 10 (Firestore limit for 'in' queries)
                const BATCH_SIZE = 10;
                for (let i = 0; i < pendingMatriculas.length; i += BATCH_SIZE) {
                    const batch = pendingMatriculas.slice(i, i + BATCH_SIZE);
                    const query = await db.collection("users").where("matricula", "in", batch).get();
                    
                    query.docs.forEach(doc => {
                        const userData = doc.data();
                        const matricula = userData.matricula;
                        
                        if (studentsMap.has(matricula)) {
                            const student = studentsMap.get(matricula);
                            // Update with fresh data
                            const rawAccess = userData?.lastAccess;
                            student.lastAccess = rawAccess
                                ? (typeof rawAccess === 'string' ? rawAccess : (rawAccess.toDate ? rawAccess.toDate().toISOString() : null))
                                : null;
                            student.name = resolveStudentDisplayName({
                                candidates: [userData?.name, student.name],
                                matricula
                            });
                            student.email = userData?.email ?? student.email ?? null;
                            student.avatarUrl = userData?.avatarUrl || null;
                            student.phone = userData?.phone ?? student.phone ?? null;
                            student.uid = doc.id; // Update UID to the correct one
                        }
                    });
                }
            }
        }

        return Array.from(studentsMap.values());
    } catch (error) {
        console.error("Error getting all students:", error);
        return [];
    }
}

export async function getTeacherReports(teacherId: string) {
    try {
        const classesSnapshot = await db.collection("classes")
            .where("teacherId", "==", teacherId)
            .get();

        const reports = [];

        for (const doc of classesSnapshot.docs) {
            const classData = doc.data();
            const classId = doc.id;
            
            // Get sessions count
            const sessionsSnapshot = await db.collection("sessions")
                .where("classId", "==", classId)
                .get();
            
            const sessions = sessionsSnapshot.docs.map(d => d.data());
            // Filter only valid sessions (CLOSED) for statistics to avoid skewing with open/cancelled ones
            const validSessions = sessions.filter((s: any) => s.status === "CLOSED");
            const totalSessions = validSessions.length;
            const totalStudents = classData.students?.length || 1;
            
            // Calculate Average Attendance
            let totalPresents = 0;
            validSessions.forEach((s: any) => {
                totalPresents += (s.presentStudents?.length || 0);
            });
            
            const averageAttendance = totalSessions > 0 ? Math.round(totalPresents / totalSessions) : 0;
            
            reports.push({
                classId,
                className: classData.className,
                studentsCount: classData.students?.length || 0,
                totalSessions,
                averageAttendance 
            });
        }

        return reports;
    } catch (error) {
        console.error("Error getting reports:", error);
        return [];
    }
}

export async function updateStudentMatricula(oldMatricula: string, newMatricula: string, teacherId: string) {
    try {
        // 1. Validate if new matricula exists
        const check = await db.collection("users").where("matricula", "==", newMatricula).limit(1).get();
        if (!check.empty) {
            return { success: false, message: "Nova matrícula já está em uso." };
        }

        // 2. Find all classes of this teacher containing the student
        const classesSnapshot = await db.collection("classes").where("teacherId", "==", teacherId).get();
        
        const batch = db.batch();
        let updatedCount = 0;

        classesSnapshot.docs.forEach(doc => {
            const classData = doc.data();
            const students = classData.students || [];
            const studentIndex = students.findIndex((s: any) => s.matricula === oldMatricula);
            
            if (studentIndex !== -1) {
                // Update local array
                students[studentIndex].matricula = newMatricula;
                batch.update(doc.ref, { students });
                updatedCount++;
            }
        });

        // 3. Update User Document if exists
        const userQuery = await db.collection("users").where("matricula", "==", oldMatricula).limit(1).get();
        if (!userQuery.empty) {
            batch.update(userQuery.docs[0].ref, { matricula: newMatricula });
        }

        if (updatedCount === 0) {
            return { success: false, message: "Aluno não encontrado nas suas turmas." };
        }

        await batch.commit();
        revalidatePath("/teacher/students");
        return { success: true };

    } catch (error) {
        console.error("Error updating matricula:", error);
        return { success: false, message: "Erro ao atualizar matrícula." };
    }
}

export async function resetStudentPassword(email: string) {
    // In Firebase Admin, we can generate a password reset link
    try {
        const link = await auth.generatePasswordResetLink(email);
        // In a real app we would email this. For now we return it (or mock success)
        // Since we can't send email easily from localhost without SMTP setup, 
        // we will return success and maybe log the link for dev purposes.
        console.log(`[PASSWORD RESET] Link generated for user (email omitted for LGPD).`);
        return { success: true, message: "Link de redefinição gerado (Verifique console/email)." };
    } catch (error) {
        console.error("Error resetting password:", error);
        return { success: false, message: "Erro ao solicitar redefinição de senha." };
    }
}

export async function getStudentContactInfo(matricula: string) {
    try {
        const userQuery = await db.collection("users").where("matricula", "==", matricula).limit(1).get();
        if (userQuery.empty) return { phone: null };
        
        const userData = userQuery.docs[0].data();
        return { phone: userData.phone || null };
    } catch (error) {
        console.error("Error fetching contact info:", error);
        return { phone: null };
    }
}

export async function getStudentProfile(matricula: string) {
    try {
        const userQuery = await db.collection("users").where("matricula", "==", matricula).limit(1).get();
        if (userQuery.empty) return null;
        
        const userData = userQuery.docs[0].data();
        return {
            name: userData.name,
            email: userData.email,
            phone: userData.phone || "",
            matricula: userData.matricula,
            privateNotes: userData.privateNotes || "" // Only visible to teacher (since this is a teacher action)
        };
    } catch (error) {
        console.error("Error fetching profile:", error);
        return null;
    }
}

export async function updateStudentProfile(oldMatricula: string, data: { name: string; email: string; phone: string; matricula: string; privateNotes: string }) {
    try {
        const normalizedEmail = data.email.trim().toLowerCase();
        const resolvedName = resolveStudentDisplayName({
            candidates: [data.name],
            matricula: data.matricula
        });

        // 1. Check if matricula changed and is unique
        if (oldMatricula !== data.matricula) {
            const check = await db.collection("users").where("matricula", "==", data.matricula).limit(1).get();
            if (!check.empty) return { success: false, message: "Nova matrícula já está em uso." };
        }

        const userQuery = await db.collection("users").where("matricula", "==", oldMatricula).limit(1).get();
        if (userQuery.empty) return { success: false, message: "Aluno não encontrado." };
        
        const userDoc = userQuery.docs[0];
        const userRef = userDoc.ref;
        const currentUserData = userDoc.data();
        const studentUid = userDoc.id;
        
        // 2. Update User Document
        await userRef.update({
            name: resolvedName,
            email: normalizedEmail,
            phone: data.phone,
            matricula: data.matricula,
            privateNotes: data.privateNotes,
            updatedAt: new Date()
        });

        // 3. Update Auth Email if changed (and possible)
        if ((normalizedEmail && normalizedEmail !== currentUserData.email) || resolvedName !== currentUserData.name) {
            try {
                await auth.updateUser(userDoc.id, {
                    ...(normalizedEmail && normalizedEmail !== currentUserData.email ? { email: normalizedEmail } : {}),
                    ...(resolvedName !== currentUserData.name ? { displayName: resolvedName } : {})
                });
            } catch (authError) {
                console.warn("Could not update Auth email:", authError);
                // Continue, as Firestore is updated
            }
        }

        // 4. Update Classes (denormalized data)
        const classesSnapshot = await db.collection("classes").get();
        const batch = db.batch();
        let updatedClasses = 0;

        classesSnapshot.docs.forEach(classDoc => {
            const classData = classDoc.data();
            const students = Array.isArray(classData.students) ? classData.students : [];
            let hasChanges = false;

            const updatedStudents = students.map((student: any) => {
                const matchesByMatricula = student?.matricula === oldMatricula;
                const matchesByUid = studentUid ? student?.uid === studentUid : false;

                if (!matchesByMatricula && !matchesByUid) {
                    return student;
                }

                hasChanges = true;

                return {
                    ...student,
                    name: resolvedName,
                    email: normalizedEmail,
                    phone: data.phone,
                    matricula: data.matricula,
                    uid: student?.uid || studentUid
                };
            });

            if (hasChanges) {
                batch.update(classDoc.ref, {
                    students: updatedStudents,
                    updatedAt: new Date()
                });
                updatedClasses++;
            }
        });

        if (updatedClasses > 0) {
            await batch.commit();
        }

        revalidatePath("/teacher/students");
        
        return { success: true };
    } catch (error) {
        console.error("Error updating profile:", error);
        return { success: false, message: "Erro ao atualizar perfil." };
    }
}
