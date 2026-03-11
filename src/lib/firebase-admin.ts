import "server-only";
import admin from "firebase-admin";
import { join } from "path";
import { readFileSync, existsSync } from "fs";

export function createFirebaseAdminApp() {
  if (admin.apps.length > 0) {
    return admin.app();
  }

  // Check for environment variables first (Preferred for Vercel)
  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    const projectId = process.env.FIREBASE_PROJECT_ID.trim();
    return admin.initializeApp({
      credential: admin.credential.cert({
        projectId: projectId,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL.trim(),
        // Handle Vercel's newline escaping in env vars
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n').trim(),
      }),
      databaseURL: `https://${projectId}-default-rtdb.firebaseio.com`,
    });
  }

  const serviceAccountPath = join(process.cwd(), "prezenzaa-vlista-firebase-adminsdk-fbsvc-598ec046d2.json");
  
  if (!existsSync(serviceAccountPath)) {
    console.error("Firebase Service Account file not found at:", serviceAccountPath);
    // Fallback to avoid crash, but DB calls will fail
    throw new Error("Firebase Service Account not found. Please add the JSON file to the project root.");
  }
  
  const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, "utf8"));

  return admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: `https://${serviceAccount.project_id}-default-rtdb.firebaseio.com`,
  });
}

const firebaseApp = createFirebaseAdminApp();
export const db = firebaseApp.firestore();
export const auth = firebaseApp.auth();
export const database = firebaseApp.database();
