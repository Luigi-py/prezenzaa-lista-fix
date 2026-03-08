"use server";

import { db } from "@/lib/firebase-admin";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { sendWhatsAppMessage } from "@/lib/whatsapp";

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
      name: userData?.name || "Estudante",
      matricula: userData?.matricula || "N/A",
      email: userData?.email || "",
      phone: userData?.phone || "", // Added phone to return
      course: userData?.course || "Curso não definido",
      period: userData?.period || "1º Período",
      profilePhoto: userData?.avatarUrl || null,
      linkedinUrl: userData?.linkedinUrl || "",
      xp: userData?.gamification?.xp || 0,
      notifications: userData?.notifications || { email: true, whatsapp: false }, // Added notifications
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
export async function updateStudentProfile(userId: string, data: { name?: string; course?: string; phone?: string; profilePhoto?: string; notifications?: { email: boolean; whatsapp: boolean } }) {
    try {
        const userRef = db.collection("users").doc(userId);
        const userDoc = await userRef.get();
        
        if (!userDoc.exists) {
            return { success: false, message: "Usuário não encontrado" };
        }

        const updates: any = {};
        if (data.name) updates.name = data.name;
        if (data.course) updates.course = data.course;
        if (data.phone) updates.phone = data.phone;
        if (data.profilePhoto) updates.avatarUrl = data.profilePhoto; // Map profilePhoto to avatarUrl
        if (data.notifications) updates.notifications = data.notifications; // Update notifications preference
        
        updates.updatedAt = new Date();

        await userRef.update(updates);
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
