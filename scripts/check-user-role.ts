
import * as admin from 'firebase-admin';

// Initialize Firebase Admin (Inline to avoid server-only issues)
const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_KEY
  ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY)
  : require('../prezenzaa-vlista-firebase-adminsdk-fbsvc-598ec046d2.json');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

async function checkUser(email: string) {
  console.log(`Checking user with email: ${email}`);
  try {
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
