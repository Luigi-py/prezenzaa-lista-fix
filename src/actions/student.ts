"use server";

import { db } from "@/lib/firebase-admin";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export async function getStudentData(userId: string) {
  try {
    const userDoc = await db.collection("users").doc(userId).get();
    if (!userDoc.exists) throw new Error("User not found");

    const userData = userDoc.data();
    
    // Get recent attendance
    const attendanceSnapshot = await db.collection("attendance")
      .where("studentId", "==", userId)
      .orderBy("timestamp", "desc")
      .limit(5)
      .get();

    const history = await Promise.all(attendanceSnapshot.docs.map(async (doc) => {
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

    return {
      name: userData?.name || "Aluno",
      matricula: userData?.matricula || "N/A",
      linkedinUrl: userData?.linkedinUrl || "",
      xp: userData?.gamification?.xp || 0,
      badges: userData?.gamification?.badges || [],
      history
    };
  } catch (error) {
    console.error("Error fetching student data:", error);
    return null;
  }
}
