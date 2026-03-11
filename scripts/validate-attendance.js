
const { createRequire } = require('module');
const admin = require('firebase-admin');

// Initialize Firebase Admin (Inline)
let serviceAccount;
try {
  serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_KEY
    ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY)
    : require('../prezenzaa-vlista-firebase-adminsdk-fbsvc-598ec046d2.json');
} catch (e) {
  console.error("Could not load service account key:", e.message);
  process.exit(1);
}

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: `https://${serviceAccount.project_id}-default-rtdb.firebaseio.com`
  });
}

const db = admin.firestore();

async function validateAttendance() {
  console.log("Starting Attendance Validation...");
  
  try {
    console.log("Fetching sessions...");
    const sessionsSnapshot = await db.collection('sessions').get();
    console.log(`Found ${sessionsSnapshot.size} sessions.`);

    let issuesFound = 0;

    for (const doc of sessionsSnapshot.docs) {
        const session = doc.data();
        const sessionId = doc.id;
        const recordedCount = session.presentStudents ? session.presentStudents.length : 0;
        
        // Count actual attendance docs
        const attendanceSnapshot = await db.collection('attendance').where('sessionId', '==', sessionId).get();
        const actualCount = attendanceSnapshot.size;
        
        if (recordedCount !== actualCount) {
            console.log(`[MISMATCH] Session ${sessionId} (${session.status}) - Recorded: ${recordedCount}, Actual: ${actualCount}`);
            
            // Auto-fix logic
            if (actualCount > recordedCount) {
                console.log(`  -> Fixing session ${sessionId}...`);
                const studentIds = [...new Set(attendanceSnapshot.docs.map(d => d.data().studentId))];
                await db.collection('sessions').doc(sessionId).update({
                    presentStudents: studentIds,
                    updatedAt: new Date(),
                    note: "Attendance synced by validation script"
                });
                console.log(`  -> Fixed. New count: ${studentIds.length}`);
                issuesFound++;
            }
        }
    }

    if (issuesFound === 0) {
        console.log("All sessions are consistent.");
    } else {
        console.log(`Validation complete. ${issuesFound} sessions fixed.`);
    }

  } catch (error) {
    console.error("Validation Error:", error);
  }
}

validateAttendance();
