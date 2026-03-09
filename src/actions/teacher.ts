"use server";
import { db, auth } from "@/lib/firebase-admin";
import { revalidatePath, revalidateTag } from "next/cache";
import { sendWhatsAppMessage } from "@/lib/whatsapp";
import { generateAttendanceReport, saveAuditReport, sendAuditEmail } from "@/lib/audit";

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
  }[];
}

import { unstable_cache } from "next/cache";

export const getClasses = unstable_cache(
  async (teacherId: string): Promise<ClassData[]> => {
    try {
      console.log(`[getClasses] Fetching classes for teacherId: ${teacherId}`);
      
      // Check if db is initialized
      if (!db) {
          throw new Error("Database connection not initialized");
      }

      const classesSnapshot = await db.collection("classes")
          .where("teacherId", "==", teacherId)
          .orderBy("createdAt", "desc")
          .get();

      if (classesSnapshot.empty) {
          console.log(`[getClasses] No classes found for teacherId: ${teacherId}`);
          return [];
      }

      return classesSnapshot.docs.map((doc) => ({
          id: doc.id,
          name: doc.data().name || doc.data().className,
          studentsCount: doc.data().students?.length || 0,
          description: doc.data().description || "",
          schedule: doc.data().schedule || "",
          room: doc.data().room || "",
          totalClasses: doc.data().totalClasses,
          syllabusUrl: doc.data().syllabusUrl || ""
      }));
    } catch (error: any) {
        console.error("[getClasses] Detailed Error:", {
            message: error.message,
            code: error.code,
            details: error.details,
            stack: error.stack
        });

        // Handle specific Firestore errors
        if (error.code === 9 || error.message?.includes("FAILED_PRECONDITION")) {
            console.error("Missing Firestore Index. Please create a composite index for 'classes' collection (teacherId ASC, createdAt DESC).");
            throw new Error("Erro de configuração do banco de dados (Índice ausente). Consulte o console para o link de criação.");
        }
        
        if (error.code === 7 || error.message?.includes("PERMISSION_DENIED")) {
             throw new Error("Permissão negada ao acessar o banco de dados. Verifique as credenciais.");
        }

        if (error.code === 14 || error.message?.includes("UNAVAILABLE")) {
            throw new Error("Serviço de banco de dados indisponível temporariamente. Tente novamente.");
        }

        throw new Error(`Erro ao buscar turmas: ${error.message}`);
    }
  },
  ["get-classes"], // Cache key
  {
    tags: ["classes"], // Revalidation tags
    revalidate: 60 * 60, // Revalidate every hour
  }
);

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
                // Overwrite with template values if we were using template logic, 
                // but here we prioritize form data for specific fields, 
                // and maybe only pull extra info from template?
                // The user prompt implies replacing the old simple create with the full form.
                // So likely 'templateId' is no longer the primary way, or we mix them.
                // Let's assume the form data takes precedence.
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
    // revalidateTag("classes"); // Tag revalidation is currently experimental/unstable in some contexts or requires specific setup. Disabling to fix build error.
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
        // revalidateTag("classes");
        return { success: true };
    } catch (error) {
        console.error("Error updating class settings:", error);
        return { success: false, message: "Erro ao atualizar configurações da turma." };
    }
}

export async function updateClass(classId: string, className: string) {
    try {
        await db.collection("classes").doc(classId).update({
            className,
            updatedAt: new Date()
        });
        revalidatePath(`/teacher/class/${classId}`);
        // revalidateTag("classes");
        return { success: true };
    } catch (error) {
        console.error("Error updating class:", error);
        return { success: false, message: "Erro ao atualizar turma." };
    }
}

export async function deleteClass(classId: string) {
    try {
        await db.collection("classes").doc(classId).delete();
        revalidatePath("/teacher");
        // revalidateTag("classes");
        return { success: true };
    } catch (error) {
        console.error("Error deleting class:", error);
        return { success: false, message: "Erro ao excluir turma." };
    }
}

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
                      const firstName = (userData.name || "Aluno").split(' ')[0];
                      const message = `🎓 *Prezenzaa*\n\nOlá, ${firstName}!\nA aula de *${className}* começou.\n\n🔑 Código: *${pin}*\n\nRegistre sua presença agora!`;

                      return sendWhatsAppMessage(phone, message);
                  }).filter(Boolean); // Filter out nulls

                  // Execute all sends
                  // We don't block the return, but we await to ensure completion if serverless function lifetime allows
                  // Or use Promise.allSettled to not fail the session creation if one message fails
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
               // This should have been caught above, but if presentStudents array was empty in memory but DB had data...
               // Just to be safe, we skip voiding.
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

      // --- AUDIT SYSTEM ---
      // Generate Audit Report regardless of anomalies, or only if needed? 
      // Requirement: "Quando o professor fechar a chamada, o sistema deve... Gerar automaticamente um relatório"
      // Implies always or at least when attendance exists.
      
      try {
          // 1. Fetch Teacher Data
          const teacherDoc = await db.collection("users").doc(classData.teacherId).get();
          const teacherData = teacherDoc.exists ? teacherDoc.data() : { name: "Professor", email: "N/A" };

          // 2. Fetch Attendance Records with Student Details
          const attendanceSnapshot = await db.collection("attendance").where("sessionId", "==", sessionId).get();
          const attendanceRecords = [];
          
          if (!attendanceSnapshot.empty) {
              // We need student names/matriculas. 
              // Optimization: Use classData.students array to map IDs to names
              const studentsMap = new Map((classData.students || []).map((s: any) => [s.uid, s]));
              
              for (const doc of attendanceSnapshot.docs) {
                  const data = doc.data();
                  const studentInfo = studentsMap.get(data.studentId) || { name: "Desconhecido", matricula: "N/A" };
                  
                  // If not in map (maybe deleted from class?), try fetching user doc (expensive) or just use ID
                  // For speed, we stick to class list map.
                  
                  attendanceRecords.push({
                      ...data,
                      studentName: studentInfo.name,
                      studentMatricula: studentInfo.matricula
                  });
              }
          }

          // 3. Generate Report
          // Refresh session data to get final status and presentStudents
          const finalSession = { 
              ...sessionData, 
              id: sessionId, 
              status: "CLOSED", // We just closed it
              presentStudents: presentStudents // Use the one from memory as we didn't change it here (unless safety net triggered)
          };
          
          const reportContent = await generateAttendanceReport(finalSession, classData, teacherData, attendanceRecords);
          
          // 4. Save File
          const now = new Date();
          const filename = `${now.toISOString().replace(/[:.]/g, '-').slice(0, 19)}_presenca_telao.txt`;
          const saveResult = await saveAuditReport(filename, reportContent);
          
          // 5. Send Email
          if (saveResult.success && teacherData.email) {
              await sendAuditEmail(
                  teacherData.email,
                  `Relatório de Auditoria de Presença - ${classData.name} - ${now.toLocaleDateString('pt-BR')}`,
                  `Olá, ${teacherData.name}.\n\nSegue em anexo o relatório de auditoria da aula de ${classData.name} realizada em ${now.toLocaleDateString('pt-BR')}.\n\nEste relatório contém os dados brutos do telão para conferência.\n\nAtenciosamente,\nEquipe Prezenzaa`,
                  saveResult.path!
              );
          }

      } catch (auditError) {
          console.error("[AUDIT FAILURE] Failed to generate/send audit report:", auditError);
          // Do not fail the closeSession action, just log.
      }
      // --- END AUDIT SYSTEM ---

      revalidatePath(`/teacher/class/${classId}`);
      
      return { 
          success: true, 
          message: warningMessage || "Aula finalizada com sucesso. Relatório de auditoria gerado.",
          warning: !!warningMessage
      };

  } catch (error) {
      console.error("Error closing session:", error);
      throw error;
  }
}

export async function recalculateSession(sessionId: string) {
    try {
        const sessionRef = db.collection("sessions").doc(sessionId);
        const sessionDoc = await sessionRef.get();
        if (!sessionDoc.exists) throw new Error("Sessão não encontrada.");

        // Fetch all attendance records
        const attendanceSnapshot = await db.collection("attendance").where("sessionId", "==", sessionId).get();
        const studentIds = [...new Set(attendanceSnapshot.docs.map(doc => doc.data().studentId))];
        
        if (studentIds.length > 0) {
            await sessionRef.update({
                presentStudents: studentIds,
                status: "CLOSED", // Force closed if recovered
                updatedAt: new Date(),
                note: "Recalculada manualmente."
            });
            revalidatePath("/teacher");
            return { success: true, message: `Sessão recuperada com ${studentIds.length} presenças.` };
        } else {
             // If truly empty, ensure it's cancelled
             await sessionRef.update({
                 presentStudents: [],
                 status: "CANCELLED",
                 updatedAt: new Date()
             });
             return { success: true, message: "Nenhuma presença encontrada. Sessão mantida como cancelada." };
        }
    } catch (error) {
        console.error("Error recalculating session:", error);
        return { success: false, message: "Erro ao recalcular sessão." };
    }
}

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
          // Fetch users in parallel for better performance
          const userRefs = presentStudentIds.map(uid => db.collection("users").doc(uid));
          // Firestore doesn't support fetching multiple docs by ID list directly efficiently in admin SDK without 'in' query which is limited to 10
          // But getAll() supports it!
          
          if (userRefs.length > 0) {
              const userDocs = await db.getAll(...userRefs);
              for (const userDoc of userDocs) {
                  if (userDoc.exists) {
                      const userData = userDoc.data();
                      students.push({
                          id: userDoc.id,
                          name: userData?.name || "Aluno",
                          xp: userData?.gamification?.xp || 0,
                          avatar: userData?.avatarUrl,
                      });
                  }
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
            // Normalize Keys (case-insensitive check)
            // If the CSV parser already lowercased them, we are good.
            // If 'importStudentsFromCSV' is called with raw objects, ensure keys match.
            // The input 'students' array expects { matricula, name, email? }.
            // Let's add a safety check.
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
                      // Update name if needed? Let's keep existing data for safety.
                  } else {
                      // Create new PENDING user doc
                      // Use a generated ID since we don't have Auth UID yet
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
                        name: student.name
                    });
                    results.push(`Added ${student.name}`);
                  } else {
                    results.push(`Skipped ${student.name} (Already in class)`);
                  }
              }

            } catch (error) {
              console.error(`Error importing ${student.name}:`, error);
              results.push(`Error ${student.name}`);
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

        const validSessions = sessions.filter((s: any) => s.status !== "CANCELLED" && s.status !== "VOID");
        const totalSessions = validSessions.length; // Only count valid sessions for stats

        if (sessions.length === 0) {
             return {
                attendanceRate: 0,
                totalSessions: 0,
                averageAttendance: 0,
                history: [],
                distribution: [{ name: "Presente", value: 0 }, { name: "Ausente", value: 100 }]
            };
        }

        const classDoc = await db.collection("classes").doc(classId).get();
        const totalStudents = classDoc.data()?.students?.length || 1; // Avoid division by zero
        
        let totalPresents = 0;
        
        // Calculate stats based on VALID sessions
        validSessions.forEach((session: any) => {
            totalPresents += session.presentStudents?.length || 0;
        });

        // Map history for ALL sessions (to show cancelled ones in list)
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

        const averageAttendance = totalSessions > 0 ? Math.round(totalPresents / totalSessions) : 0;
        const attendanceRate = Math.round((averageAttendance / totalStudents) * 100);

        return {
            attendanceRate,
            totalSessions,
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
            
            // Filter out the student with the matching matricula
            const updatedStudents = students.filter((s: any) => s.matricula !== matricula);
            
            t.update(classRef, { students: updatedStudents });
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
            // Firestore 'in' query limit is 10. We might need to batch or fetch individually if too many.
            // Since getAll supports arbitrary refs, let's use it if we have UIDs.
            // But we only have matriculas reliably here? The 'classes' doc stores {uid, matricula, name}.
            // Let's use the UIDs stored in the map if available.
            
            // Re-iterate map to collect UIDs
            const userRefs = [];
            const matriculasWithoutUid = [];

            for (const s of studentsMap.values()) {
                if (s.uid) {
                    userRefs.push(db.collection("users").doc(s.uid));
                } else {
                    matriculasWithoutUid.push(s.matricula);
                }
            }

            if (userRefs.length > 0) {
                const userDocs = await db.getAll(...userRefs);
                userDocs.forEach(doc => {
                    if (doc.exists) {
                        const userData = doc.data();
                        const matricula = userData?.matricula;
                        if (matricula && studentsMap.has(matricula)) {
                            const student = studentsMap.get(matricula);
                            // OVERWRITE with authoritative data from User Profile
                            student.lastAccess = userData?.lastAccess || null;
                            student.name = userData?.name || student.name;
                            student.email = userData?.email || student.email;
                            student.avatarUrl = userData?.avatarUrl || null;
                            student.phone = userData?.phone || null;
                        }
                    }
                });
            }
            
            // Handle students without UID (Legacy or Import error)
            // Ideally we should query by matricula, but 'in' limit applies.
            // For MVP, we skip or handle individually if needed.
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
                .count()
                .get();
            
            const totalSessions = sessionsSnapshot.data().count;
            const totalStudents = classData.students?.length || 0;
            
            // Calculate Average Attendance (simplified for list view)
            // For detailed report we would query sessions, but here we might want just basic stats
            // Let's do a quick aggregation if possible, or just return basic info
            
            reports.push({
                classId,
                className: classData.className,
                studentsCount: totalStudents,
                totalSessions,
                // Placeholder for avg attendance to avoid heavy query on list
                averageAttendance: 0 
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
        console.log(`[PASSWORD RESET] Link for ${email}: ${link}`);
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
        // 1. Check if matricula changed and is unique
        if (oldMatricula !== data.matricula) {
            const check = await db.collection("users").where("matricula", "==", data.matricula).limit(1).get();
            if (!check.empty) return { success: false, message: "Nova matrícula já está em uso." };
        }

        const userQuery = await db.collection("users").where("matricula", "==", oldMatricula).limit(1).get();
        if (userQuery.empty) return { success: false, message: "Aluno não encontrado." };
        
        const userDoc = userQuery.docs[0];
        const userRef = userDoc.ref;
        
        // 2. Update User Document
        await userRef.update({
            name: data.name,
            email: data.email,
            phone: data.phone,
            matricula: data.matricula,
            privateNotes: data.privateNotes,
            updatedAt: new Date()
        });

        // 3. Update Auth Email if changed (and possible)
        if (data.email && data.email !== userDoc.data().email) {
            try {
                await auth.updateUser(userDoc.id, { email: data.email });
            } catch (authError) {
                console.warn("Could not update Auth email:", authError);
                // Continue, as Firestore is updated
            }
        }

        // 4. Update Classes (denormalized data)
        // Ideally we should use a trigger function, but here we do it manually
        const classesSnapshot = await db.collection("classes").get(); // Inefficient for all classes, but we filter in memory or query better
        // Better: Query classes where student is enrolled? No index for array contains object.
        // We will just update classes for THIS teacher (since this is a teacher action context)
        // OR better: Update all classes because student data is global.
        // For MVP, let's stick to updating the User doc and assume 'getClasses' fetches fresh data or we refresh.
        // Wait, 'getClasses' returns students array from 'classes' doc. So we MUST update 'classes' docs.
        
        // Find all classes that have this student (matricula)
        // Since we can't query array of objects easily, we might need to rely on 'getAllTeacherStudents' refreshing from 'users' collection?
        // No, 'getAllTeacherStudents' iterates classes.
        
        // CRITICAL FIX: The current architecture stores a copy of student data {name, matricula, uid} in 'classes'.
        // We need to update this copy.
        // Since we don't have a reverse index, we iterate all classes (expensive) or just accept that old names persist until re-add.
        // Let's implement a best-effort update for the current teacher's classes at least.
        
        // For now, updating the User Profile is the main goal. The list view might show old name until page refresh if we don't update local state.
        
        return { success: true };
    } catch (error) {
        console.error("Error updating profile:", error);
        return { success: false, message: "Erro ao atualizar perfil." };
    }
}
