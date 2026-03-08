import { NextResponse } from "next/server";
import { auth, db } from "@/lib/firebase-admin";

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const email = searchParams.get("email");

    if (!email) {
        return NextResponse.json({ error: "Email required" }, { status: 400 });
    }

    try {
        const debugInfo: any = {};

        // 1. Check Auth
        try {
            const userRecord = await auth.getUserByEmail(email);
            debugInfo.auth = {
                uid: userRecord.uid,
                email: userRecord.email,
                displayName: userRecord.displayName,
                disabled: userRecord.disabled,
                metadata: userRecord.metadata
            };

            // 2. Check Firestore
            const userDoc = await db.collection("users").doc(userRecord.uid).get();
            if (userDoc.exists) {
                debugInfo.firestore = userDoc.data();
            } else {
                debugInfo.firestore = "MISSING_DOC";
            }

        } catch (error: any) {
            if (error.code === 'auth/user-not-found') {
                debugInfo.auth = "NOT_FOUND";
            } else {
                debugInfo.authError = error.message;
            }
        }

        // 3. Check Firestore by Email (in case of mismatch)
        const emailQuery = await db.collection("users").where("email", "==", email).get();
        if (!emailQuery.empty) {
            debugInfo.firestoreByEmail = emailQuery.docs.map(d => ({ id: d.id, ...d.data() }));
        } else {
            debugInfo.firestoreByEmail = "NONE";
        }

        return NextResponse.json(debugInfo);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
