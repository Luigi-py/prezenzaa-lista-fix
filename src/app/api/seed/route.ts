import { NextResponse } from "next/server";
import { auth, db } from "@/lib/firebase-admin";

export async function GET() {
  try {
    const users = [
      {
        email: process.env.SEED_TEACHER_EMAIL || "teacher@demo.com",
        password: process.env.SEED_TEACHER_PASSWORD || "demo123",
        role: "TEACHER",
        displayName: "Prof. Demo",
        matricula: "PROF001",
        bio: "Professor de Engenharia de Software",
        linkedinUrl: "https://linkedin.com/in/profleonardo",
        gamification: { xp: 1000, streak: 5, badges: ["Early Adopter"] },
      },
      {
        email: process.env.SEED_STUDENT_EMAIL || "student@demo.com",
        password: process.env.SEED_STUDENT_PASSWORD || "demo123",
        role: "STUDENT",
        displayName: "Aluno Demo",
        matricula: "2026001",
        bio: "Estudante de Ciência da Computação",
        linkedinUrl: "https://linkedin.com/in/joaosilva",
        gamification: { xp: 150, streak: 2, badges: ["First Check-in"] },
      },
    ];

    const results = [];

    for (const userData of users) {
      let userRecord;
      try {
        userRecord = await auth.getUserByEmail(userData.email);
        results.push(`User ${userData.email} already exists.`);
      } catch (error) {
        if ((error as { code?: string }).code === "auth/user-not-found") {
          userRecord = await auth.createUser({
            email: userData.email,
            password: userData.password,
            displayName: userData.displayName,
          });
          results.push(`User ${userData.email} created.`);
        } else {
          throw error;
        }
      }

      await db.collection("users").doc(userRecord.uid).set(
        {
          uid: userRecord.uid,
          email: userData.email,
          role: userData.role,
          name: userData.displayName,
          matricula: userData.matricula,
          bio: userData.bio,
          linkedinUrl: userData.linkedinUrl,
          gamification: userData.gamification,
          createdAt: new Date(),
        },
        { merge: true }
      );
      results.push(`User ${userData.email} profile updated/created.`);
    }

    return NextResponse.json({ success: true, message: results });
  } catch (error) {
    console.error("Seeding error:", error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
