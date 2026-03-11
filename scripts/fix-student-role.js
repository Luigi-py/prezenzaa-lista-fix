
const admin = require('firebase-admin');

// Initialize Firebase Admin (Inline to avoid server-only issues)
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
const auth = admin.auth();

async function fixUserRole(email) {
  try {
    console.log(`Searching for user: ${email}...`);
    const userRecord = await auth.getUserByEmail(email);
    console.log(`Auth UID: ${userRecord.uid}`);
    
    const userRef = db.collection('users').doc(userRecord.uid);
    const doc = await userRef.get();
    
    if (!doc.exists) {
        console.log("Firestore document NOT FOUND!");
        return;
    }
    
    const data = doc.data();
    console.log("Current Data:", JSON.stringify(data, null, 2));
    
    if (data.role !== 'STUDENT') {
        console.log(`Role is '${data.role}'. Updating to 'STUDENT'...`);
        await userRef.update({ role: 'STUDENT' });
        console.log("Update successful.");
    } else {
        console.log("Role is already correct ('STUDENT').");
    }
    
  } catch (error) {
    console.error("Error:", error);
  }
}

fixUserRole('leonardo@prezenzaa.com');
