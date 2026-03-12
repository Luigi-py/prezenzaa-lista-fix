"use server";

import { db } from "@/lib/firebase-admin";

export async function testFirebaseAdmin() {
    try {
        // Tentar ler uma coleção qualquer para testar permissão
        await db.collection("users").limit(1).get();
        return { success: true, message: "Firebase Admin conectado com sucesso!" };
    } catch (error: any) {
        console.error("Firebase Admin Error:", error);
        return { 
            success: false, 
            message: `Erro no Firebase Admin: ${error.message}`,
            code: error.code
        };
    }
}

export async function checkEnvVars() {
    // Retornar status das variáveis (sem valores)
    return {
        NEXT_PUBLIC_FIREBASE_API_KEY: !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        FIREBASE_PROJECT_ID: !!process.env.FIREBASE_PROJECT_ID,
        FIREBASE_CLIENT_EMAIL: !!process.env.FIREBASE_CLIENT_EMAIL,
        FIREBASE_PRIVATE_KEY: !!process.env.FIREBASE_PRIVATE_KEY,
        // Check for quotes
        hasQuotes_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.startsWith('"'),
        hasQuotes_PRIVATE_KEY: process.env.FIREBASE_PRIVATE_KEY?.startsWith('"'),
    };
}
