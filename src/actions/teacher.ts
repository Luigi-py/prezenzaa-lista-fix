"use server";
import { db, auth } from "@/lib/firebase-admin";
import { revalidatePath } from "next/cache";

export interface ClassData {
  id: string;
  name: string;
  studentsCount: number;
  description?: string;
  schedule?: string;
  room?: string;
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

export async function getClasses(teacherId: string): Promise<ClassData[]> {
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
        name: doc.data().className,
        studentsCount: doc.data().students?.length || 0,
        description: doc.data().description || "",
        schedule: doc.data().schedule || "",
        room: doc.data().room || ""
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
}

export async function createClass(teacherId: string, className: string) {
  if (!className.trim()) {
      return { success: false, message: "Nome da turma é obrigatório." };
  }

  try {
    console.log(`[createClass] Creating class '${className}' for teacher: ${teacherId}`);
    
    const newClassRef = await db.collection("classes").add({
      teacherId,
      className,
      students: [],
      createdAt: new Date(),
      description: "",
      schedule: "",
      room: ""
    });
    
    console.log(`[createClass] Success. ID: ${newClassRef.id}`);
    revalidatePath("/teacher");
    return { success: true, class: { id: newClassRef.id, name: className, studentsCount: 0 } };
  } catch (error: any) {
      console.error("[createClass] Error:", error);
      
      if (error.code === 7 || error.message?.includes("PERMISSION_DENIED")) {
           return { success: false, message: "Sem permissão para criar turmas." };
      }

      return { success: false, message: `Erro ao criar turma: ${error.message}` };
  }
}

export async function updateClassSettings(classId: string, settings: { description?: string; schedule?: string; room?: string }) {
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
      return { sessionId: sessionRef.id, pin };
  } catch (error) {
      console.error("Error creating session:", error);
      throw new Error("Erro ao criar sessão.");
  }
}

export async function closeSession(sessionId: string) {
  try {
      await db.collection("sessions").doc(sessionId).update({
        status: "CLOSED",
      });
      return { success: true };
  } catch (error) {
      console.error("Error closing session:", error);
      throw error;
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
                          name: userData.name || "Aluno",
                          xp: userData.gamification?.xp || 0,
                          avatar: userData.avatarUrl,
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

export async function importStudentsFromCSV(classId: string, students: { matricula: string; name: string; email: string }[]) {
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
            try {
              let userRecord;
              try {
                userRecord = await auth.getUserByEmail(student.email);
              } catch (error) {
                 const err = error as { code?: string };
                if (err.code === "auth/user-not-found") {
                  userRecord = await auth.createUser({
                    email: student.email,
                    password: "defaultPassword123", // Should prompt user to change
                    displayName: student.name,
                  });
                } else {
                  throw error;
                }
              }

              // Create/Update user doc
              const userRef = db.collection("users").doc(userRecord.uid);
              t.set(userRef, {
                uid: userRecord.uid,
                email: student.email,
                name: student.name,
                matricula: student.matricula,
                role: "STUDENT",
                gamification: { xp: 0, streak: 0, badges: [] },
              }, { merge: true });

              if (!classStudentsMap.has(student.matricula)) {
                classStudents.push({
                    uid: userRecord.uid,
                    matricula: student.matricula,
                    name: student.name
                });
                results.push(`Added ${student.name}`);
              } else {
                results.push(`Skipped ${student.name} (Already in class)`);
              }

            } catch (error) {
              console.error(`Error importing ${student.email}:`, error);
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

export async function addStudentToClass(classId: string, student: { name: string; matricula: string; email: string }) {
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

        const totalSessions = sessions.length;
        if (totalSessions === 0) {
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
        const history = sessions.map((session: any) => {
            const presentCount = session.presentStudents?.length || 0;
            totalPresents += presentCount;
            const absentCount = Math.max(0, totalStudents - presentCount);
            
            return {
                date: session.createdAt?.toDate ? session.createdAt.toDate().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : "N/A",
                present: presentCount,
                absent: absentCount
            };
        });

        const averageAttendance = Math.round(totalPresents / totalSessions);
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
}

export async function getMaterials(classId: string): Promise<Material[]> {
    try {
        const materialsSnapshot = await db.collection("classes").doc(classId).collection("materials")
            .orderBy("createdAt", "desc")
            .get();
            
        return materialsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        })) as Material[];
    } catch (error) {
        console.error("Error fetching materials:", error);
        return [];
    }
}

export async function addMaterial(classId: string, material: Omit<Material, "id" | "createdAt">) {
    try {
        const newMaterialRef = await db.collection("classes").doc(classId).collection("materials").add({
            ...material,
            createdAt: new Date().toISOString()
        });
        
        return { 
            success: true, 
            material: { 
                id: newMaterialRef.id, 
                ...material, 
                createdAt: new Date().toISOString() 
            } 
        };
    } catch (error) {
        console.error("Error adding material:", error);
        return { success: false };
    }
}

export async function deleteMaterial(classId: string, materialId: string) {
    try {
        await db.collection("classes").doc(classId).collection("materials").doc(materialId).delete();
        return { success: true };
    } catch (error) {
         console.error("Error deleting material:", error);
         return { success: false };
    }
}
