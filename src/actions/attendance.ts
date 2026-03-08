"use server";

import { db } from "@/lib/firebase-admin";
import { headers } from "next/headers";
import { sendWhatsAppMessage } from "@/lib/evolution";
import { FieldValue } from "firebase-admin/firestore";

interface CheckInData {
  userId: string;
  accessCode: string;
  latitude: number;
  longitude: number;
}

function getHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // Distance in meters
}

export async function checkIn(data: CheckInData) {
  try {
    const { userId, accessCode, latitude, longitude } = data;
    const headersList = await headers(); // Await headers() in Next.js 15+
    const ip = headersList.get("x-forwarded-for") || "127.0.0.1";

    // 1. Find the session
    const sessionsSnapshot = await db
      .collection("sessions")
      .where("accessCode", "==", accessCode)
      .where("status", "==", "OPEN")
      .limit(1)
      .get();

    if (sessionsSnapshot.empty) {
      // For demo purposes, if accessCode is "123456", allow it as a mock session
      if (accessCode === "123456") {
        return { 
          success: true, 
          message: "Presença confirmada (MOCK)! +10 XP",
          xpEarned: 10,
          mock: true
        };
      }
      return { success: false, message: "Sessão inválida ou fechada." };
    }

    const sessionDoc = sessionsSnapshot.docs[0];
    const session = sessionDoc.data();
    const sessionId = sessionDoc.id;

    // 2. Validate Geolocation (if configured in class)
    if (session.location) {
        const distance = getHaversineDistance(
            latitude,
            longitude,
            session.location.latitude,
            session.location.longitude
        );
        
        const allowedRadius = session.allowedRadius || 100; // Default 100 meters
        
        if (distance > allowedRadius) {
            return { 
                success: false, 
                message: `Você está fora do local da aula. Distância: ${Math.round(distance)}m (Permitido: ${allowedRadius}m)` 
            };
        }
    }

    // 3. Check if already present
    if (session.presentStudents?.includes(userId)) {
      return { success: false, message: "Você já realizou o check-in nesta aula." };
    }

    // 4. Determine Badges and Bonus Points
    let pointsEarned = 10; // Base points
    let badgeEarned = null;
    
    // Early Bird: First 5 students
    const presentCount = (session.presentStudents || []).length;
    if (presentCount < 5) {
        pointsEarned += 5; // Bonus
        badgeEarned = "Early Bird";
    }

    // 5. Register Attendance
    const attendanceRef = db.collection("attendance").doc();
    await attendanceRef.set({
      sessionId,
      studentId: userId,
      timestamp: new Date(),
      ip,
      latitude,
      longitude,
      pointsEarned,
      badgeEarned
    });

    // 6. Update Session
    // Use arrayUnion to prevent race conditions
    await sessionDoc.ref.update({
      presentStudents: FieldValue.arrayUnion(userId),
    });

    // 7. Update User XP and get user data for notification
    const userRef = db.collection("users").doc(userId);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let userData: any = undefined;

    await db.runTransaction(async (t) => {
      const userDoc = await t.get(userRef);
      if (!userDoc.exists) return;
      
      userData = userDoc.data();
      const currentXp = userData?.gamification?.xp || 0;
      const currentStreak = userData?.gamification?.streak || 0;
      
      const updates: Record<string, number | FieldValue> = {
        "gamification.xp": currentXp + pointsEarned,
        "gamification.streak": currentStreak + 1,
      };

      if (badgeEarned) {
         updates["gamification.badges"] = FieldValue.arrayUnion(badgeEarned);
      }
      
      t.update(userRef, updates);
    });

    // 8. Send WhatsApp Notification (Async)
    if (session.sendWhatsApp && userData?.whatsappNumber) {
        // Don't await this to keep UI responsive
        let msg = `Olá ${userData.name}! 👋\nSua presença na aula foi confirmada com sucesso.\n\nVocê ganhou +${pointsEarned} XP! 🌟`;
        if (badgeEarned) {
            msg += `\n\n🏆 Parabéns! Você conquistou o badge: *${badgeEarned}*`;
        }
        msg += `\n\n- Equipe Prezenzaa`;

        sendWhatsAppMessage(userData.whatsappNumber, msg)
            .catch(err => console.error("Background WhatsApp error:", err));
    }

    return { 
      success: true, 
      message: badgeEarned 
        ? `Presença confirmada! +${pointsEarned} XP e Badge ${badgeEarned} 🏆` 
        : `Presença confirmada! +${pointsEarned} XP`,
      xpEarned: pointsEarned,
      badge: badgeEarned
    };
  } catch (error: any) {
    console.error("[CHECK-IN ERROR]", error);
    // Return detailed error in dev, generic in prod
    const errorMessage = process.env.NODE_ENV === "development" 
        ? `Erro: ${error.message}` 
        : "Erro ao processar check-in.";
    return { success: false, message: errorMessage };
  }
}
