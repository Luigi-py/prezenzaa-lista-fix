
const requiredEnvVars = [
  'NEXT_PUBLIC_FIREBASE_API_KEY',
  'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
  'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  'NEXT_PUBLIC_FIREBASE_APP_ID'
];

const missingVars = requiredEnvVars.filter(key => {
    const value = process.env[key];
    return !value || value.includes("SUA_API_KEY") || value.includes("SEU_APP_ID");
});

if (missingVars.length > 0) {
  console.error('\x1b[31m%s\x1b[0m', 'Error: Missing or placeholder environment variables for Firebase configuration:');
  missingVars.forEach(key => {
    console.error(`  - ${key}`);
  });
  console.error('\x1b[33m%s\x1b[0m', '\nPlease update your .env.local file with real values from the Firebase Console.');
  console.error('If deploying, ensure these are set in your CI/CD or Vercel project settings.\n');
  process.exit(1);
} else {
  console.log('\x1b[32m%s\x1b[0m', '✔ Firebase configuration environment variables are present.');
}
