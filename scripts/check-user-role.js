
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
  });
}

const auth = admin.auth();

async function checkUser(email) {
  console.log(`Checking user with email: ${email}`);
  try {
    let authUser;
    try {
        authUser = await auth.getUserByEmail(email);
        console.log(`Auth UID: ${authUser.uid}`);
    } catch (e) {
        console.log(`User not found in Auth: ${e.message}`);
    }

    const snapshot = await db.collection('users').where('email', '==', email).get();
    
    if (snapshot.empty) {
      console.log('No user found with this email.');
      return;
    }

    snapshot.forEach(doc => {
      console.log(`User Found (ID: ${doc.id}):`);
      console.log(JSON.stringify(doc.data(), null, 2));
    });

  } catch (error) {
    console.error('Error checking user:', error);
  }
}

const emailToCheck = process.argv[2] || 'leonardo@prezenzaa.com';
checkUser(emailToCheck);
