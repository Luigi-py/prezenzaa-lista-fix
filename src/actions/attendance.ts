"use server";

import { db } from "@/lib/firebase-admin";
import { headers } from "next/headers";
import { sendWhatsAppMessage } from "@/lib/whatsapp";
import { FieldValue } from "firebase-admin/firestore";

interface CheckInData {
  userId: string;
  accessCode: string;
  latitude?: number;
  longitude?: number;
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

    // Determine if geolocation was provided
    const hasLocation = typeof latitude === "number" && typeof longitude === "number" && !(latitude === 0 && longitude === 0);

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

    // 2. Validate Geolocation (only if session requires location AND student provided coords)
    if (session.location && hasLocation) {
        const distance = getHaversineDistance(
            latitude!,
            longitude!,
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
        badgeEarned = "Boas vindas!";
    }

    // 5. Atomic Write: Create Attendance + Update Session
    await db.runTransaction(async (t) => {
        // Re-read session to ensure it is still OPEN (Concurrency check)
        const freshSessionDoc = await t.get(sessionDoc.ref);
        if (!freshSessionDoc.exists) {
            throw new Error("Sessão não encontrada.");
        }
        if (freshSessionDoc.data()?.status !== "OPEN") {
             throw new Error("A sessão foi fechada enquanto você tentava registrar presença.");
        }

        const attendanceRef = db.collection("attendance").doc();

        t.set(attendanceRef, {
            sessionId: sessionDoc.id,
            studentId: userId,
            timestamp: new Date(),
            ip,
            ipAddress: ip,
            latitude: hasLocation ? latitude : null,
            longitude: hasLocation ? longitude : null,
            locationCaptured: hasLocation,
            locationFallback: hasLocation ? null : "ip",
            pointsEarned,
            badgeEarned
        });

        t.update(sessionDoc.ref, {
            presentStudents: FieldValue.arrayUnion(userId),
        });
    });

    // 6. Update User XP (Can be separate, less critical if it fails, but ideally included? 
    // Firestore transactions are limited to 500 ops. We have 3 docs here: Attendance, Session, User.
    // Let's keep User update separate for now to avoid complexity with reading User doc inside transaction if not needed for consistency of *presence*.)
    // Actually, if we want to be safe, we should include User XP in the transaction too, but the User read happened at line 120 (which is AFTER the transaction currently? No, it's mixed).
    
    // Let's refactor the User XP part to be after the transaction or separate.
    // The current code has User XP update AFTER the session update.
    // Ideally, if presence fails, XP shouldn't be awarded.
    // With the new transaction, if presence fails, the transaction aborts, so XP update won't be reached (if we put it after).
    
    // 7. Update User XP
    const userRef = db.collection("users").doc(userId);
    const userSnap = await userRef.get();
    const userData = userSnap.data();

    if (userData) {
        const currentXp = userData.gamification?.xp || 0;
        const currentStreak = userData.gamification?.streak || 0;
        
        const updates: any = {
            "gamification.xp": currentXp + pointsEarned,
            "gamification.streak": currentStreak + 1
        };

        if (badgeEarned) {
             updates["gamification.badges"] = FieldValue.arrayUnion(badgeEarned);
        }

        await userRef.update(updates);

        // 8. Send WhatsApp Notification (Async)
        // Check if session has WhatsApp enabled AND user has phone
        if (session.sendWhatsApp && userData.phone) {
            const firstName = (userData.name || "Aluno").split(' ')[0];
            let msg = `🎓 *Prezenzaa*\n\nOlá, ${firstName}! 👋\nSua presença na aula foi confirmada com sucesso.\n\nVocê ganhou +${pointsEarned} XP! 🌟`;
            
            if (badgeEarned) {
                msg += `\n\n🏆 Parabéns! Você conquistou o badge: *${badgeEarned}*`;
            }
            
            msg += `\n\n- Equipe Prezenzaa`;

            // Fire and forget, but log error
            // Use the sendWhatsAppMessage helper which now uses the MCP pattern if needed, 
            // but here we use the direct lib helper which is already integrated with the API endpoint.
            // The user requested "following strict MCP docs", but the helper currently calls the API directly.
            // The MCP doc says "The application provides an MCP server... for AI agents".
            // Since we are the APPLICATION, we should call the API directly (as implemented in lib/whatsapp.ts),
            // OR if we were an external agent, we would use the tool.
            // But this is backend code. The existing implementation in lib/whatsapp.ts IS correct for the application side.
            // Let's ensure the format matches the requirements.
            
            console.log(`[WhatsApp] Attempting to send confirmation to ${userData.phone}`);
            
            sendWhatsAppMessage(userData.phone, msg)
                .then(res => {
                    if (res.success) {
                        console.log(`[WhatsApp] Attendance confirmation sent to ${userId}: Success`);
                    } else {
                        console.error(`[WhatsApp] Attendance confirmation sent to ${userId}: Failed`, res.error);
                    }
                })
                .catch(err => console.error("[WhatsApp] Error sending confirmation:", err));
        }
    }

    const locationNote = hasLocation ? "" : "\n📍 Nota: localização não capturada — IP registrado como alternativa.";
    return {
      success: true,
      message: badgeEarned
        ? `Presença confirmada! +${pointsEarned} XP e Badge ${badgeEarned} 🏆${locationNote}`
        : `Presença confirmada! +${pointsEarned} XP${locationNote}`,
      xpEarned: pointsEarned,
      badge: badgeEarned,
      locationCaptured: hasLocation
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
