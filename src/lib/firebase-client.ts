"use client";

import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, sendPasswordResetEmail, Auth } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim(),
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim(),
};

let app: FirebaseApp | undefined;
let auth: Auth | undefined; // Changed to undefined to allow check
let googleProvider: GoogleAuthProvider | undefined;

try {
    // Check for critical config
    if (!firebaseConfig.apiKey) {
        throw new Error("Missing NEXT_PUBLIC_FIREBASE_API_KEY");
    }
    if (!firebaseConfig.projectId) {
        throw new Error("Missing NEXT_PUBLIC_FIREBASE_PROJECT_ID");
    }

    // Initialize Firebase only once
    console.log("[Firebase Client] Starting initialization...");
    console.log("[Firebase Client] Config Check:", {
        hasApiKey: !!firebaseConfig.apiKey,
        apiKeyLength: firebaseConfig.apiKey?.length,
        hasProjectId: !!firebaseConfig.projectId,
        projectId: firebaseConfig.projectId
    });

    app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    
    // Auth MUST be initialized after app
    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();
    
    console.log("[Firebase Client] Initialized successfully. App Name:", app.name);
} catch (error: any) {
    if (typeof window !== 'undefined') {
        console.error("[Firebase Client] Initialization Failed:", error.message);
        console.error("Please add NEXT_PUBLIC_FIREBASE_API_KEY to your .env or Vercel project settings.");
    }
    // We leave auth/googleProvider as undefined.
    // The UI must check for this.
}

export { auth, googleProvider, signInWithPopup, sendPasswordResetEmail };
