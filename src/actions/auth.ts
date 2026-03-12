"use server";

import { db, auth } from "@/lib/firebase-admin";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveStudentDisplayName, getStudentFallbackName } from "@/lib/student-name";

// ... (Mocks can be removed or kept for testing)

const LAST_ACCESS_THROTTLE_MS = 5 * 60 * 1000;

function normalizeTimestamp(value: unknown): string | null {
    if (!value) return null;
    if (typeof value === "string") return value;
    if (value instanceof Date) return value.toISOString();

    if (
        typeof value === "object" &&
        value !== null &&
        "toDate" in value &&
        typeof (value as { toDate?: () => Date }).toDate === "function"
    ) {
        return (value as { toDate: () => Date }).toDate().toISOString();
    }

    return null;
}

async function touchLastAccess(uid: string, currentValue?: unknown) {
    const currentIso = normalizeTimestamp(currentValue);

    if (currentIso) {
        const currentTime = Date.parse(currentIso);
        if (!Number.isNaN(currentTime) && Date.now() - currentTime < LAST_ACCESS_THROTTLE_MS) {
            return currentIso;
        }
    }

    const nextIso = new Date().toISOString();

    try {
        await db.collection("users").doc(uid).set({ lastAccess: nextIso }, { merge: true });
        return nextIso;
    } catch (error) {
        console.warn("Failed to update lastAccess timestamp:", error);
        return currentIso;
    }
}

async function syncStudentIdentity(uid: string, options: {
    email?: string;
    firestoreName?: unknown;
    authDisplayName?: unknown;
    matricula?: unknown;
}) {
    const { email, firestoreName, authDisplayName, matricula } = options;
    const resolvedName = resolveStudentDisplayName({
        candidates: [firestoreName, authDisplayName],
        matricula
    });

    const userUpdates: Record<string, unknown> = {};
    if (resolvedName !== firestoreName) {
        userUpdates.name = resolvedName;
    }
    if (email && email !== undefined) {
        userUpdates.email = email;
    }

    if (Object.keys(userUpdates).length > 0) {
        userUpdates.updatedAt = new Date();
        await db.collection("users").doc(uid).set(userUpdates, { merge: true });
    }

    if (resolvedName !== authDisplayName) {
        try {
            await auth.updateUser(uid, { displayName: resolvedName });
        } catch (error) {
            console.warn("Failed to sync Auth displayName:", error);
        }
    }

    return resolvedName;
}

export async function registerStudent(name: string, matricula: string, email: string) {
    try {
        // 1. Check if user already exists
        try {
            await auth.getUserByEmail(email);
            return { success: false, message: "Email já cadastrado." };
        } catch (error: any) {
            if (error.code !== 'auth/user-not-found') throw error;
        }

        // 2. Create Auth User
        const userRecord = await auth.createUser({
            email,
            password: "defaultPassword123", // Student will change this later
            displayName: name,
        });

        // 3. Create Firestore Profile
        await db.collection("users").doc(userRecord.uid).set({
            uid: userRecord.uid,
            email,
            matricula,
            name,
            role: "STUDENT",
            gamification: { xp: 0, streak: 0, badges: [] },
            createdAt: new Date(),
        });

        return { success: true, uid: userRecord.uid };
    } catch (error: any) {
        console.error("Register Error:", error);
        return { success: false, message: error.message };
    }
}

async function verifyPasswordWithFirebase(email: string, password: string) {
    // Prefer env var, fallback to process.env.NEXT_PUBLIC_FIREBASE_API_KEY
    const apiKey = process.env.FIREBASE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

    // Detectar se a API key é um placeholder (ex: "AIzaSy..." sem chave real completa)
    const isPlaceholder = !apiKey || apiKey.length < 20 || apiKey.endsWith("...");

    // --- DEV MODE BYPASS ---
    // If API Key is missing/placeholder and we are in development, bypass password check
    // This allows local testing without exposing the Web API Key
    if (isPlaceholder && process.env.NODE_ENV !== 'production') {
        console.warn("⚠️ [DEV MODE] FIREBASE_API_KEY missing or placeholder. Bypassing password check.");
        try {
            const userRecord = await auth.getUserByEmail(email);
            return userRecord.uid;
        } catch (e) {
            throw new Error("User not found in Auth (Dev Bypass)");
        }
    }

    if (isPlaceholder) {
        console.warn("FIREBASE_API_KEY not set or is placeholder. Real authentication disabled.");
        throw new Error("SERVER_CONFIG_ERROR: Missing FIREBASE_API_KEY");
    }

    const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`;

    let response: Response;
    try {
        response = await fetch(url, {
            method: 'POST',
            body: JSON.stringify({ email, password, returnSecureToken: true }),
            headers: { 'Content-Type': 'application/json' }
        });
    } catch (networkError: any) {
        // Capturar erros de rede (DNS, timeout, etc.) que o fetch pode lançar
        console.error("[verifyPassword] Network error:", networkError.message);
        throw new Error("NETWORK_ERROR: Não foi possível conectar ao serviço de autenticação.");
    }

    let data;
    try {
        data = await response.json();
    } catch (parseError) {
        console.error("[verifyPassword] Failed to parse response:", response.status);
        throw new Error("Auth service returned invalid response");
    }

    if (!response.ok) {
        throw new Error(data.error?.message || "Auth failed");
    }
    return data.localId;
}

export async function login(role: "student" | "teacher", identifier: string, codeOrPassword?: string, matricula?: string) {
  console.log(`[LOGIN ATTEMPT] Role: ${role}, Identifier: ${identifier}`);
  try {
    let uid = "";
    
    // 1. STUDENT LOGIN
    if (role === "student") {
        try {
            // Identifier is now EMAIL
            const email = identifier.trim();
            const password = codeOrPassword;
            
            if (!email || !password) {
                return { success: false, message: "Email e senha são obrigatórios." };
            }

            console.log(`[STUDENT LOGIN] Checking Auth for email: ${email}`);
            
            // Check if user exists in Auth
            let userRecord;
            try {
                userRecord = await auth.getUserByEmail(email);
                console.log(`[STUDENT LOGIN] User found in Auth: ${userRecord.uid}`);
            } catch (error: any) {
                if (error.code === 'auth/user-not-found') {
                    console.log(`[STUDENT LOGIN] User not found in Auth. Starting registration/claim flow.`);
                    
                    // USER DOES NOT EXIST IN AUTH -> CHECK IF EXISTS IN FIRESTORE BY EMAIL
                    // This allows students pre-registered by teacher (with email) to claim account without typing matricula
                    let targetMatricula = matricula;

                    if (!targetMatricula) {
                        const emailCheck = await db.collection("users").where("email", "==", email).limit(1).get();
                        if (!emailCheck.empty) {
                        targetMatricula = emailCheck.docs[0].data().matricula;
                        console.log(`[STUDENT LOGIN] Found existing Firestore user for email ${email}. Matricula: ${targetMatricula}`);
                    }
                }

                if (!targetMatricula) {
                    return { success: false, message: "Para o primeiro acesso, é obrigatório informar sua Matrícula." };
                }
                
                // Check if matricula is already taken by another user
                console.log(`[STUDENT REGISTER] Checking availability of matricula: ${targetMatricula}`);
                
                // NEW: Use limit(1) and error handling to avoid QUOTA EXCEEDED
                let matriculaCheck;
                try {
                    matriculaCheck = await db.collection("users")
                    .where("matricula", "==", targetMatricula)
                    .where("role", "==", "STUDENT")
                    .limit(1)
                    .get();
                } catch (dbError: any) {
                    if (dbError.code === 8 || dbError.message?.includes("RESOURCE_EXHAUSTED")) {
                        console.error("Firestore Quota Exceeded during registration check.");
                        return { success: false, message: "Serviço temporariamente indisponível (Cota excedida). Tente novamente mais tarde." };
                    }
                    throw dbError;
                }
                    
                if (!matriculaCheck.empty) {
                        // Check if the email matches the existing matricula
                        const existingUser = matriculaCheck.docs[0].data();
                        
                        if (existingUser.email === email) {
                             console.warn(`[STUDENT REGISTER] Matricula ${targetMatricula} matches email ${email}. Recreating Auth user.`);
                             // Edge case: User deleted from Auth but exists in Firestore. Recreate Auth.
                             // Proceed to create user below.
                        } else if (!existingUser.email && existingUser.status === "PENDING_CLAIM") {
                             // --- CLAIM ACCOUNT FLOW ---
                             console.log(`[STUDENT REGISTER] Claiming pending account for Matricula ${targetMatricula}`);
                             const pendingDocId = matriculaCheck.docs[0].id;
                             const resolvedPendingName = resolveStudentDisplayName({
                                candidates: [existingUser.name],
                                matricula: existingUser.matricula || targetMatricula
                             });
                             
                             // Create Auth User
                             const newUser = await auth.createUser({
                                email,
                                password: password || "defaultPassword123",
                                displayName: resolvedPendingName // Use name from teacher's record
                             });
                             
                             // Update Firestore Doc (Migrate from auto-ID to Auth UID if needed, or just update fields)
                             // Since we want UID to match Auth UID, we should ideally migrate the document.
                             
                             const pendingDocRef = db.collection("users").doc(pendingDocId);
                             const pendingData = (await pendingDocRef.get()).data();
                             
                             const claimTimestamp = new Date();

                             // Create new doc with Auth UID
                             await db.collection("users").doc(newUser.uid).set({
                                 ...pendingData,
                                 uid: newUser.uid,
                                 email: email,
                                 name: resolvedPendingName,
                                 status: "ACTIVE",
                                 claimedAt: claimTimestamp,
                                 lastAccess: claimTimestamp.toISOString()
                             });
                             
                             // Delete old pending doc
                             await pendingDocRef.delete();
                             
                             uid = newUser.uid;
                             console.log(`[STUDENT REGISTER] Account claimed successfully. New UID: ${uid}`);
                             
                             // Set session cookie and return immediately
                             const cookieStore = await cookies();
                             cookieStore.set("session_userid", uid, {
                                httpOnly: true,
                                secure: process.env.NODE_ENV === "production",
                                maxAge: 60 * 60 * 24 * 7,
                                path: "/",
                             });
                             
                             cookieStore.set("session_role", role, {
                                httpOnly: true,
                                secure: process.env.NODE_ENV === "production",
                                maxAge: 60 * 60 * 24 * 7,
                                path: "/",
                             });

                             cookieStore.set("session_active", "true", {
                                httpOnly: false,
                                secure: process.env.NODE_ENV === "production",
                                maxAge: 60 * 60 * 24 * 7,
                                path: "/",
                                sameSite: "lax"
                             });
                             
                             return { success: true };

                        } else {
                             console.warn(`[STUDENT REGISTER] Matricula ${targetMatricula} already taken by different email.`);
                             return { success: false, message: "Esta matrícula já está cadastrada com outro email. Contate seu professor." };
                        }
                    }
                    
                    // Create User
                    console.log(`[STUDENT REGISTER] Creating Auth user...`);
                    const fallbackStudentName = getStudentFallbackName(targetMatricula);
                    const newUser = await auth.createUser({
                        email,
                        password: password || "defaultPassword123",
                        displayName: fallbackStudentName
                    });
                    
                    console.log(`[STUDENT REGISTER] Creating Firestore profile for UID: ${newUser.uid}`);
                    await db.collection("users").doc(newUser.uid).set({
                        uid: newUser.uid,
                        email,
                        matricula: targetMatricula,
                        name: fallbackStudentName,
                        role: "STUDENT",
                        gamification: { xp: 0, streak: 0, badges: [] },
                        createdAt: new Date()
                    }, { merge: true });
                    
                    uid = newUser.uid;
                    console.log(`[STUDENT REGISTER] Registration successful.`);
                    
                } else {
                    console.error(`[STUDENT LOGIN] Auth Error:`, error);
                    throw error;
                }
            }

            if (userRecord) {
                uid = userRecord.uid;
                
                // Fetch user data to check matricula consistency (optional)
                const userDoc = await db.collection("users").doc(uid).get();
                if (!userDoc.exists) {
                    console.warn(`[STUDENT LOGIN] User exists in Auth but not in Firestore. UID: ${uid}`);
                    
                    // Try to find user by email in Firestore to recover
                    const emailCheck = await db.collection("users").where("email", "==", email).limit(1).get();
                    
                    if (!emailCheck.empty) {
                         const existingDoc = emailCheck.docs[0];
                         console.log(`[STUDENT LOGIN] Found orphan Firestore doc ${existingDoc.id}. Linking to Auth UID ${uid}.`);
                         
                         // Migrate data to new UID doc
                         const data = existingDoc.data();
                         await db.collection("users").doc(uid).set({
                            ...data,
                            uid,
                            email,
                            name: resolveStudentDisplayName({
                                candidates: [data?.name, userRecord.displayName],
                                matricula: data?.matricula
                            })
                         }, { merge: true });
                         
                         // Optional: Delete old doc if IDs differ (careful with this)
                    } else {
                        // Create basic profile
                        await db.collection("users").doc(uid).set({
                            uid,
                            email,
                            role: "STUDENT",
                            name: resolveStudentDisplayName({
                                candidates: [userRecord.displayName],
                                neutralFallback: "Aluno"
                            }),
                            gamification: { xp: 0, streak: 0, badges: [] },
                            createdAt: new Date()
                        }, { merge: true });
                    }
                } else {
                    const userData = userDoc.data();
                    console.log(`[STUDENT LOGIN] Firestore Data for ${uid}:`, JSON.stringify(userData));
                    
                    const userRole = userData?.role ? String(userData.role).trim().toUpperCase() : "UNKNOWN";
                    console.log(`[STUDENT LOGIN] Normalized Role: '${userRole}'`);

                    if (userRole !== "STUDENT") {
                         return { success: false, message: `Este email não pertence a um aluno. (Perfil: ${userRole || 'Indefinido'})` };
                    }
                }

                // Verify password (mock check for demo)
                // In production, this should be handled by Client SDK or verifyPassword helper
                // For this demo, we check against a hardcoded value for the test user
                // REPLACED WITH ENV VAR FOR SECURITY
                const demoStudentEmail = process.env.DEMO_STUDENT_EMAIL || "student@demo.com";
                const demoStudentPass = process.env.DEMO_STUDENT_PASS || "demo123";

                let isPasswordValid = false;

                // 1. Check Demo Creds
                if (email === demoStudentEmail && password === demoStudentPass) {
                    isPasswordValid = true;
                }

                // 2. Check Real Creds (if not demo and password provided)
                if (!isPasswordValid && password) {
                    try {
                        const verifiedUid = await verifyPasswordWithFirebase(email, password);
                        if (verifiedUid === uid) {
                             isPasswordValid = true;
                        }
                    } catch (e: any) {
                        console.log("Firebase Password Verify failed:", e.message);
                    }
                }

                if (!isPasswordValid) {
                     return { success: false, message: "Senha incorreta." };
                }

                const syncedUserDoc = await db.collection("users").doc(uid).get();
                if (syncedUserDoc.exists) {
                    const syncedUserData = syncedUserDoc.data();
                    await syncStudentIdentity(uid, {
                        email,
                        firestoreName: syncedUserData?.name,
                        authDisplayName: userRecord?.displayName,
                        matricula: syncedUserData?.matricula
                    });
                }
                
                console.log(`[STUDENT LOGIN] Login successful for UID: ${uid}`);
            }
            
        } catch (error: any) {
            console.error("[STUDENT LOGIN] Critical Error:", error);
            return { success: false, message: `Erro no login: ${error.message}` };
        }
    } 
            // 2. TEACHER LOGIN (Firebase Auth)
            else {
                try {
                    // Log attempt for debugging
                    console.log(`[TEACHER LOGIN] Attempting login for ${identifier}`);
                    
                    // Verify Password using Firebase Auth REST API (simulating Client SDK)
                    // We prefer this over the hardcoded demo logic
                    
                    try {
                        // Ensure codeOrPassword is provided
                        if (!codeOrPassword) throw new Error("Senha obrigatória");
                        
                        const verifiedUid = await verifyPasswordWithFirebase(identifier, codeOrPassword);
                        uid = verifiedUid;
                        console.log(`[TEACHER LOGIN] Firebase Auth Success. UID: ${uid}`);
                    } catch (e: any) {
                        console.error("[TEACHER LOGIN] Firebase Verify Error:", e.message);
                        
                        // FALLBACK: Check Hardcoded Demo Credentials if Firebase fails (for legacy/dev support)
                        const demoTeacherEmail = process.env.DEMO_TEACHER_EMAIL || "teacher@demo.com";
                        const demoTeacherPass = process.env.DEMO_TEACHER_PASS || "demo123";

                        if (identifier === demoTeacherEmail && codeOrPassword === demoTeacherPass) {
                             console.warn("[TEACHER LOGIN] Using Demo Credentials Fallback");
                             // We need a UID. If verify failed, maybe user doesn't exist in Auth?
                             // Try to get by email to find UID.
                             const userRecord = await auth.getUserByEmail(identifier);
                             uid = userRecord.uid;
                        } else {
                             // Re-throw original error if fallback also fails
                             throw e;
                        }
                    }

                } catch (error: any) {
                     console.error("[TEACHER LOGIN] Final Error:", error);
                     // Provide more specific error messages
                     if (error.message.includes("EMAIL_NOT_FOUND") || error.code === 'auth/user-not-found') {
                         return { success: false, message: "Email não encontrado." };
                     }
                     if (error.message.includes("INVALID_PASSWORD") || error.message.includes("INVALID_LOGIN_CREDENTIALS")) {
                         return { success: false, message: "Senha incorreta." };
                     }
                     if (error.message.includes("SERVER_CONFIG_ERROR")) {
                         return { success: false, message: "Erro de configuração no servidor (API Key)." };
                     }
                     
                     return { success: false, message: `Erro no login: ${error.message}` };
                }
            }

    // Set session cookie
    // FORCE SECURE FALSE FOR LOCALHOST DEBUGGING IF NEEDED
    // But let's check NODE_ENV first
    console.log(`[LOGIN ENV] NODE_ENV: ${process.env.NODE_ENV}`);
    
    const isProduction = process.env.NODE_ENV === "production";
    
    if (!uid) {
        console.error("[LOGIN CRITICAL] UID is empty! Cannot set session.");
        return { success: false, message: "Erro interno: ID do usuário inválido." };
    }
    
    console.log(`[LOGIN SUCCESS] Setting session cookie for UID: ${uid}, Role: ${role}. Secure: ${isProduction}`);
    
    await touchLastAccess(uid);

    const cookieStore = await cookies();
    
    // Set cookies with explicit attributes
    cookieStore.set("session_userid", uid, {
        httpOnly: true, // Prevent JS access
        secure: isProduction, // HTTPS only in production
        maxAge: 60 * 60 * 24 * 7, // 1 week
        path: "/",
        sameSite: "lax"
    });
    
    cookieStore.set("session_role", role, {
        httpOnly: true,
        secure: isProduction,
        maxAge: 60 * 60 * 24 * 7,
        path: "/",
        sameSite: "lax"
    });
    
    // Set a client-accessible cookie for debug/UI checks (optional but helpful)
    cookieStore.set("session_active", "true", {
        httpOnly: false, // JS can read this to know session exists
        secure: isProduction,
        maxAge: 60 * 60 * 24 * 7,
        path: "/",
        sameSite: "lax"
    });

    console.log("[LOGIN] Cookies set successfully.");
    return { success: true };
  } catch (error) {
    console.error("Login error:", error);
    return { success: false, message: "Erro inesperado ao realizar login." };
  }
}

export async function logout() {
  (await cookies()).delete("session_userid");
  (await cookies()).delete("session_role");
  redirect("/");
}

/**
 * Handles Google Login (Social Auth).
 * Verifies the ID token sent from the client and establishes a session.
 * 
 * @param {string} idToken - The Firebase Auth ID Token.
 * @returns {Promise<{success: boolean, message?: string}>}
 */
export async function loginWithGoogle(idToken: string) {
    try {
        console.log("[GOOGLE LOGIN] Verifying ID Token...");
        const decodedToken = await auth.verifyIdToken(idToken);
        const uid = decodedToken.uid;
        const email = decodedToken.email;
        const name = resolveStudentDisplayName({
            candidates: [decodedToken.name],
            neutralFallback: "Aluno"
        });

        if (!email) {
            return { success: false, message: "Email não fornecido pelo Google." };
        }

        console.log(`[GOOGLE LOGIN] Token verified. UID: ${uid}, Email: ${email}`);

        // Check if user exists in Firestore
        const userDoc = await db.collection("users").doc(uid).get();
        let role = "STUDENT"; // Default role for social login

        if (!userDoc.exists) {
            // Check if email exists (Pre-registered by teacher)
            const emailCheck = await db.collection("users").where("email", "==", email).limit(1).get();
            
            if (!emailCheck.empty) {
                // Link existing Firestore user to this Auth UID
                const existingDoc = emailCheck.docs[0];
                const existingData = existingDoc.data();
                
                console.log(`[GOOGLE LOGIN] Linking existing email user ${existingDoc.id} to Google UID ${uid}`);
                const resolvedExistingName = resolveStudentDisplayName({
                    candidates: [existingData.name, name],
                    matricula: existingData.matricula
                });
                
                // Migrate data
                await db.collection("users").doc(uid).set({
                    ...existingData,
                    uid: uid,
                    email,
                    name: resolvedExistingName,
                    avatarUrl: decodedToken.picture || null,
                    lastAccess: new Date().toISOString()
                });

                try {
                    await auth.updateUser(uid, { displayName: resolvedExistingName });
                } catch (error) {
                    console.warn("Failed to sync Google displayName:", error);
                }
                
                // If the old ID was different (e.g. auto-generated), we might want to delete it or keep it.
                // For safety, we keep it but update the active one.
                role = existingData.role || "STUDENT";
            } else {
                // New User -> Create basic Student profile
                // NOTE: Social login users might not have a matricula yet.
                // We will create them as PENDING_SETUP or just allow them in but prompt for matricula later?
                // For this MVP, we create a generated matricula or require update.
                console.log(`[GOOGLE LOGIN] Creating new user profile for ${uid}`);
                
                await db.collection("users").doc(uid).set({
                    uid,
                    email,
                    name,
                    role: "STUDENT",
                    avatarUrl: decodedToken.picture || null,
                    gamification: { xp: 0, streak: 0, badges: [] },
                    createdAt: new Date(),
                    lastAccess: new Date().toISOString(),
                    authProvider: "google"
                });
            }
        } else {
            // User exists
            const userData = userDoc.data();
            role = userData?.role || "STUDENT";
            const resolvedExistingName = resolveStudentDisplayName({
                candidates: [userData?.name, name],
                matricula: userData?.matricula
            });
            
            // Update last access
            await db.collection("users").doc(uid).update({
                lastAccess: new Date().toISOString(),
                avatarUrl: decodedToken.picture || userData.avatarUrl, // Update avatar if needed
                email,
                name: resolvedExistingName,
                updatedAt: new Date()
            });

            try {
                await auth.updateUser(uid, { displayName: resolvedExistingName });
            } catch (error) {
                console.warn("Failed to sync existing Google displayName:", error);
            }
        }

        // Set Cookies
        const isProduction = process.env.NODE_ENV === "production";
        const cookieStore = await cookies();
        
        cookieStore.set("session_userid", uid, {
            httpOnly: true,
            secure: isProduction,
            maxAge: 60 * 60 * 24 * 7,
            path: "/",
            sameSite: "lax"
        });
        
        cookieStore.set("session_role", role, {
            httpOnly: true,
            secure: isProduction,
            maxAge: 60 * 60 * 24 * 7,
            path: "/",
            sameSite: "lax"
        });

        return { success: true };

    } catch (error) {
        console.error("[GOOGLE LOGIN] Error:", error);
        return { success: false, message: "Falha na autenticação com Google." };
    }
}

export async function getSession() {
  const cookieStore = await cookies();
  const userId = cookieStore.get("session_userid")?.value;
  const role = cookieStore.get("session_role")?.value;
  
  console.log(`[SESSION CHECK] UserID cookie: ${userId ? "Present" : "Missing"}, Role cookie: ${role ? "Present" : "Missing"}`);

  if (!userId) {
      console.log("[SESSION] No session_userid cookie found.");
      return null;
  }

  // OPTIMISTIC SESSION
  // If we have cookies, assume valid for initial render speed.
  // The full data fetch can happen inside components.
  // But our 'init' functions depend on this returning data.
  
  try {
      const userDoc = await db.collection("users").doc(userId).get();
      
      if (!userDoc.exists) {
          // If Firestore fails to find user, maybe it's a new user or deleted.
          // Don't kill session immediately unless critical.
          console.warn(`[SESSION] User doc not found for ID: ${userId}`);
          return null; 
      }
      
      const data = userDoc.data();
      const rawRole = role || data?.role;
      const normalizedRole = rawRole ? rawRole.toUpperCase().trim() : null;
      
      // Serialize Firestore Timestamps to strings/Dates to avoid "Only plain objects" error in Next.js Client Components
      const safeData = { ...data };
      
      // List of known timestamp fields to convert
      const timeFields = ['createdAt', 'updatedAt', 'lastAccess', 'claimedAt'];
      timeFields.forEach(field => {
          if (safeData[field] && typeof safeData[field].toDate === 'function') {
              safeData[field] = safeData[field].toDate().toISOString();
          }
      });

      if (normalizedRole === "STUDENT") {
          safeData.name = resolveStudentDisplayName({
              candidates: [safeData.name],
              matricula: safeData.matricula
          });
          const refreshedLastAccess = await touchLastAccess(userId, safeData.lastAccess);
          if (refreshedLastAccess) {
              safeData.lastAccess = refreshedLastAccess;
          }
      }

      return {
          ...safeData,
          uid: userId,
          role: normalizedRole, // Return normalized role
          originalRole: rawRole, // Keep original for debug
      };
  } catch (error) {
      console.error("[SESSION] Error fetching session:", error);
      // On error (e.g. network), return basic session if cookies exist
      // This prevents logout during flaky connection
      if (userId) {
          console.log("[SESSION] Returning offline session due to error.");
          return { uid: userId, role: role || "student", name: "Usuário (Offline)" };
      }
      return null;
  }
}
