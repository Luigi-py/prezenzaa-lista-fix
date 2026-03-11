
const { createRequire } = require('module');
// const require = createRequire(import.meta.url); 
// Since we are running with node, and it might treat .js as CJS if no type module.
// But the error said "Reparsing as ES module because module syntax was detected".
// So let's just write a pure CJS file and avoid 'import' keyword.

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

async function inspectAttendance() {
  console.log("Fetching last 20 attendance records...");
  try {
    let snapshot;
    try {
        snapshot = await db.collection('attendance')
        .orderBy('timestamp', 'desc')
        .limit(20)
        .get();
    } catch (e) {
        console.log("Ordering by timestamp failed, fetching without order...");
        snapshot = await db.collection('attendance').limit(20).get();
    }

    if (snapshot.empty) {
      console.log("No attendance records found.");
      return;
    }

    console.log(`Found ${snapshot.size} records.`);
    snapshot.forEach(doc => {
      const data = doc.data();
      console.log(`ID: ${doc.id}`);
      console.log(`  SessionId: ${data.sessionId}`);
      console.log(`  StudentId: ${data.studentId}`);
      console.log(`  Timestamp:`, data.timestamp ? (data.timestamp.toDate ? data.timestamp.toDate().toISOString() : data.timestamp) : 'N/A');
      console.log('---');
    });

  } catch (error) {
    console.error("Error fetching attendance:", error);
  }
}

inspectAttendance();
