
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

async function inspectTodaySessions() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  console.log(`Inspecting sessions since: ${today.toISOString()}`);

  try {
    const sessionsSnapshot = await db.collection('sessions')
      .where('createdAt', '>=', today)
      .get();

    if (sessionsSnapshot.empty) {
      console.log("No sessions found for today.");
      return;
    }

    console.log(`Found ${sessionsSnapshot.size} sessions.`);
    
    for (const doc of sessionsSnapshot.docs) {
        const data = doc.data();
        const sessionId = doc.id;
        const presentCount = data.presentStudents ? data.presentStudents.length : 0;
        
        // Count actual attendance docs
        const attendanceSnapshot = await db.collection('attendance').where('sessionId', '==', sessionId).count().get();
        const actualCount = attendanceSnapshot.data().count;
        
        console.log(`Session ID: ${sessionId}`);
        console.log(`  ClassId: ${data.classId}`);
        console.log(`  Status: ${data.status}`);
        console.log(`  Created At: ${data.createdAt.toDate().toISOString()}`);
        console.log(`  Session.presentStudents: ${presentCount}`);
        console.log(`  Attendance Collection: ${actualCount}`);
        
        if (presentCount !== actualCount) {
            console.log(`  [MISMATCH DETECTED] Diff: ${actualCount - presentCount}`);
        } else {
            console.log(`  [OK] Counts match.`);
        }
        console.log('---');
    }

  } catch (error) {
    console.error("Error inspecting sessions:", error);
  }
}

inspectTodaySessions();
