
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

async function migrateRoles() {
  console.log("Starting Role Migration (student -> STUDENT)...");
  
  try {
    // 1. Query for lowercase 'student'
    const snapshotLower = await db.collection('users').where('role', '==', 'student').get();
    console.log(`Found ${snapshotLower.size} users with role 'student'.`);

    // 2. Query for mixed case or whitespace (manual iteration if needed, but let's trust exact match first)
    // Firestore is case sensitive.
    
    const batch = db.batch();
    let count = 0;
    const MAX_BATCH_SIZE = 400; // Safety limit

    for (const doc of snapshotLower.docs) {
        const user = doc.data();
        console.log(`Migrating user ${doc.id} (${user.email || user.name})...`);
        
        batch.update(doc.ref, { 
            role: "STUDENT",
            updatedAt: new Date(),
            migrationNote: "Role case fixed by script"
        });
        
        count++;
        if (count >= MAX_BATCH_SIZE) {
            await batch.commit();
            console.log(`Committed batch of ${count} updates.`);
            count = 0;
        }
    }

    if (count > 0) {
        await batch.commit();
        console.log(`Committed final batch of ${count} updates.`);
    }

    console.log("Migration Complete.");

  } catch (error) {
    console.error("Migration Error:", error);
  }
}

migrateRoles();
