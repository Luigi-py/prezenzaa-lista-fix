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
let auth: Auth;
let googleProvider: GoogleAuthProvider;

try {
    // Initialize Firebase only once
    // Check if config is valid (at least apiKey and projectId)
    if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
        if (typeof window !== 'undefined') {
            console.warn("Firebase Config missing. Auth will fail.");
        }
        throw new Error("Missing Firebase Config");
    }

    app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();
} catch (error) {
    console.warn("Firebase Client initialization skipped (Build/SSR or missing config).");
    // Mock auth object to prevent build crashes
    auth = {} as Auth;
    googleProvider = {} as GoogleAuthProvider;
}

export { auth, googleProvider, signInWithPopup, sendPasswordResetEmail };
