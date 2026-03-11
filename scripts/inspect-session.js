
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

async function inspectSession() {
  const sessionId = 'fBvP4QHRLnstiWrGjDfJ'; // From previous script output
  console.log(`Inspecting session: ${sessionId}`);

  try {
    const doc = await db.collection('sessions').doc(sessionId).get();
    if (!doc.exists) {
      console.log("Session not found.");
      return;
    }

    const data = doc.data();
    console.log(`Status: ${data.status}`);
    console.log(`PresentStudents Count: ${data.presentStudents ? data.presentStudents.length : 0}`);
    console.log(`PresentStudents Array:`, JSON.stringify(data.presentStudents || []));

    // Check attendance collection count
    const attendanceSnapshot = await db.collection('attendance').where('sessionId', '==', sessionId).count().get();
    console.log(`Actual Attendance Docs: ${attendanceSnapshot.data().count}`);

  } catch (error) {
    console.error("Error inspecting session:", error);
  }
}

inspectSession();
