const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// Initialize Firebase Admin (Standalone for script)
const serviceAccountPath = path.join(__dirname, '../prezenzaa-vlista-firebase-adminsdk-fbsvc-598ec046d2.json');

if (!fs.existsSync(serviceAccountPath)) {
    console.error("Service Account file not found at:", serviceAccountPath);
    process.exit(1);
}

const serviceAccount = require(serviceAccountPath);

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

const db = admin.firestore();

async function backupCollection(collectionName) {
    console.log(`Backing up ${collectionName}...`);
    const snapshot = await db.collection(collectionName).get();
    const data = [];
    snapshot.forEach(doc => {
        data.push({ id: doc.id, ...doc.data() });
    });
    return data;
}

async function runBackup() {
    const backupDir = path.join(__dirname, '../backups');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir);
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const collections = ['users', 'classes', 'sessions', 'attendance', 'notifications'];
    const backupData = {};

    try {
        for (const col of collections) {
            backupData[col] = await backupCollection(col);
        }

        const filePath = path.join(backupDir, `backup-${timestamp}.json`);
        fs.writeFileSync(filePath, JSON.stringify(backupData, null, 2));
        console.log(`✅ Backup successfully saved to ${filePath}`);
        console.log(`Summary:`);
        Object.keys(backupData).forEach(col => {
            console.log(`  - ${col}: ${backupData[col].length} documents`);
        });

    } catch (error) {
        console.error("❌ Backup failed:", error);
    }
}

runBackup();
