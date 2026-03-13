"use server";

import { db, auth } from "@/lib/firebase-admin";
import { revalidatePath } from "next/cache";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { sendWhatsAppMessage } from "@/lib/whatsapp";
import { resolveStudentDisplayName } from "@/lib/student-name";

/**
 * Fetches comprehensive data for the student dashboard.
 * @param {string} userId - The student's user ID
 * @returns {Promise<Object|null>} Student data including profile, xp, and history
 */
export async function getStudentData(userId: string) {
  try {
    const userDoc = await db.collection("users").doc(userId).get();
    if (!userDoc.exists) throw new Error("User not found");

    const userData = userDoc.data();
    
    // Get recent attendance
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let history: any[] = [];
    try {
        // Query WITHOUT orderBy to avoid index requirement
        const attendanceSnapshot = await db.collection("attendance")
          .where("studentId", "==", userId)
          .get();
        
        // Sort in memory
        const sortedDocs = attendanceSnapshot.docs.sort((a, b) => {
            const timeA = a.data().timestamp?.toMillis ? a.data().timestamp.toMillis() : 0;
            const timeB = b.data().timestamp?.toMillis ? b.data().timestamp.toMillis() : 0;
            return timeB - timeA; // Descending
        });

        // Limit to 5
        const recentDocs = sortedDocs.slice(0, 5);
    
        history = await Promise.all(recentDocs.map(async (doc) => {
            const data = doc.data();
            let className = "Aula";
            
            // Fetch session info to get class name
            if (data.sessionId) {
                const sessionDoc = await db.collection("sessions").doc(data.sessionId).get();
                if (sessionDoc.exists) {
                    const sessionData = sessionDoc.data();
                    if (sessionData?.classId) {
                         const classDoc = await db.collection("classes").doc(sessionData.classId).get();
                         if (classDoc.exists) {
                             className = classDoc.data()?.className || "Aula";
                         }
                    }
                }
            }
            
            // Format timestamp
            let dateStr = "";
            if (data.timestamp && data.timestamp.toDate) {
                dateStr = format(data.timestamp.toDate(), "dd MMM • HH:mm", { locale: ptBR });
            }
    
            return {
                id: doc.id,
                className,
                date: dateStr,
                xp: data.pointsEarned || 10
            };
        }));
    } catch (error: any) {
        console.warn("[getStudentData] Error fetching attendance history:", error.message);
        // Return empty history instead of failing completely
        history = [];
    }

    return {
      name: resolveStudentDisplayName({
        candidates: [userData?.name],
        matricula: userData?.matricula,
        neutralFallback: "Estudante"
      }),
      matricula: userData?.matricula || "N/A",
      email: userData?.email || "",
      phone: userData?.phone || "", // Added phone to return
      course: userData?.course || "Curso não definido",
      period: userData?.period || "1º Período",
      profilePhoto: userData?.avatarUrl || null,
      linkedinUrl: userData?.linkedinUrl || "",
      xp: userData?.gamification?.xp || 0,
      notifications: userData?.notifications || { email: true, whatsapp: false }, // Added notifications
      preferences: userData?.preferences || { theme: "system", language: "pt-BR" }, // System preferences
      badges: (userData?.gamification?.badges || []).map((b: any) => {
          if (typeof b === 'string') {
              return { name: b, color: "#3B82F6", icon: "star" }; // Default blue
          }
          return {
              name: b.name || "Badge",
              color: b.color || "#3B82F6",
              icon: b.icon || "star"
          };
      }),
      history
    };
  } catch (error) {
    console.error("Error fetching student data:", error);
    return null;
  }
}

/**
 * Fetches study materials relevant to the student based on their enrolled classes.
 * @param {string} userId - The student's user ID
 * @returns {Promise<Array<Object>>} List of materials
 */
export async function updateStudentProfile(userId: string, data: { name?: string; email?: string; course?: string; phone?: string; profilePhoto?: string; notifications?: { email: boolean; whatsapp: boolean }; preferences?: { theme: string; language: string; twoFactorEnabled?: boolean } }) {
    try {
        const userRef = db.collection("users").doc(userId);
        const userDoc = await userRef.get();
        
        if (!userDoc.exists) {
            return { success: false, message: "Usuário não encontrado" };
        }

        const currentUserData = userDoc.data() || {};
        const nextName = data.name !== undefined
            ? resolveStudentDisplayName({
                candidates: [data.name, currentUserData?.name],
                matricula: currentUserData?.matricula,
                neutralFallback: "Estudante"
            })
            : undefined;
        const nextEmail = typeof data.email === "string" ? data.email.trim().toLowerCase() : undefined;
        const nextCourse = typeof data.course === "string" ? data.course.trim() : undefined;
        const nextPhone = typeof data.phone === "string" ? data.phone.trim() : undefined;

        if (nextEmail !== undefined) {
            if (!nextEmail) {
                return { success: false, message: "Informe um email válido." };
            }

            const existingEmailQuery = await db.collection("users")
                .where("email", "==", nextEmail)
                .limit(1)
                .get();

            if (!existingEmailQuery.empty && existingEmailQuery.docs[0].id !== userId) {
                return { success: false, message: "Este email já está em uso por outro usuário." };
            }
        }

        const authUpdates: { email?: string; displayName?: string } = {};

        if (nextEmail !== undefined && nextEmail !== currentUserData?.email) {
            authUpdates.email = nextEmail;
        }

        if (nextName && nextName !== currentUserData?.name) {
            authUpdates.displayName = nextName;
        }

        if (Object.keys(authUpdates).length > 0) {
            try {
                await auth.updateUser(userId, authUpdates);
            } catch (error: any) {
                console.error("Error updating Auth profile:", error);

                if (error?.code === "auth/email-already-exists") {
                    return { success: false, message: "Este email já está em uso." };
                }

                if (error?.code === "auth/invalid-email") {
                    return { success: false, message: "Email inválido." };
                }

                return { success: false, message: "Erro ao atualizar email do aluno." };
            }
        }

        const updates: Record<string, unknown> = {};
        if (nextName !== undefined) updates.name = nextName;
        if (nextEmail !== undefined) updates.email = nextEmail;
        if (nextCourse !== undefined) updates.course = nextCourse;
        if (nextPhone !== undefined) updates.phone = nextPhone;
        if (data.profilePhoto !== undefined) updates.avatarUrl = data.profilePhoto || null; // Map profilePhoto to avatarUrl
        if (data.notifications) updates.notifications = data.notifications; // Update notifications preference
        if (data.preferences) updates.preferences = data.preferences; // Update system preferences (theme, language)
        
        updates.updatedAt = new Date();

        await userRef.update(updates);

        const currentMatricula = currentUserData?.matricula;
        const classesSnapshot = await db.collection("classes").get();
        const batch = db.batch();
        let hasClassUpdates = false;

        classesSnapshot.docs.forEach((classDoc) => {
            const classData = classDoc.data();
            const students = Array.isArray(classData.students) ? classData.students : [];
            let changed = false;

            const updatedStudents = students.map((student: any) => {
                const matchesByUid = student?.uid === userId;
                const matchesByMatricula = currentMatricula ? student?.matricula === currentMatricula : false;

                if (!matchesByUid && !matchesByMatricula) {
                    return student;
                }

                changed = true;

                return {
                    ...student,
                    uid: student?.uid || userId,
                    name: nextName ?? student?.name,
                    email: nextEmail ?? student?.email ?? null,
                    phone: nextPhone ?? student?.phone ?? null,
                };
            });

            if (changed) {
                hasClassUpdates = true;
                batch.update(classDoc.ref, {
                    students: updatedStudents,
                    updatedAt: new Date()
                });
            }
        });

        if (hasClassUpdates) {
            await batch.commit();
        }

        revalidatePath("/student");
        revalidatePath("/student/settings");
        revalidatePath("/teacher/students");

        return { success: true };
    } catch (error) {
        console.error("Error updating student profile:", error);
        return { success: false, message: "Erro ao atualizar perfil" };
    }
}

export async function getStudentMaterials(userId: string) {
    try {
        const userDoc = await db.collection("users").doc(userId).get();
        if (!userDoc.exists) return [];
        const userData = userDoc.data();
        const matricula = userData?.matricula;

        // 1. Find classes where student is enrolled
        // Ideally we should store classIds in user doc, but for now we search
        // We iterate all classes because 'students' is an array of objects
        const classesSnapshot = await db.collection("classes").get();
        const studentClasses = classesSnapshot.docs.filter(doc => {
            const students = doc.data().students || [];
            return students.some((s: any) => s.matricula === matricula);
        });

        // 2. Fetch materials for each class
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const materials: any[] = [];
        for (const classDoc of studentClasses) {
            const classData = classDoc.data();
            const matsSnapshot = await classDoc.ref.collection("materials")
                .orderBy("classDate", "desc")
                .get();
            
            for (const matDoc of matsSnapshot.docs) {
                const mat = matDoc.data();
                
                // 1. Filter by visibility (Hidden materials are not shown to students)
                if (mat.isVisible === false) continue;

                // 2. Filter by targetMatricula if set
                if (mat.targetMatricula && mat.targetMatricula !== matricula) continue;
                
                materials.push({
                    id: matDoc.id,
                    className: classData.className,
                    ...mat,
                    createdAt: mat.createdAt instanceof Date ? mat.createdAt.toISOString() : mat.createdAt
                });
            }
        }

        // Sort all by date desc
        return materials.sort((a, b) => {
            const dateA = a.classDate || a.createdAt;
            const dateB = b.classDate || b.createdAt;
            return dateB.localeCompare(dateA);
        });

    } catch (error) {
        console.error("Error fetching student materials:", error);
        return [];
    }
}
