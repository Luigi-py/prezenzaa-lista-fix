const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// Carregar .env.production manualmente
const envPath = path.join(__dirname, '../.env.production');
if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf8');
    envConfig.split('\n').forEach(line => {
        const [key, value] = line.split('=');
        if (key && value) {
            // Remover aspas e tratar newlines
            let cleanValue = value.trim();
            if (cleanValue.startsWith('"') && cleanValue.endsWith('"')) {
                cleanValue = cleanValue.slice(1, -1);
            }
            process.env[key.trim()] = cleanValue;
        }
    });
}

if (!admin.apps.length) {
  try {
    if (process.env.FIREBASE_PRIVATE_KEY) {
        // Garantir que a chave privada esteja formatada corretamente
        const privateKey = process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n');
        
        admin.initializeApp({
            credential: admin.credential.cert({
                projectId: process.env.FIREBASE_PROJECT_ID,
                clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                privateKey: privateKey,
            })
        });
    } else {
        throw new Error('FIREBASE_PRIVATE_KEY not found in .env.production');
    }
  } catch (error) {
    console.error('Erro ao inicializar Firebase:', error.message);
    process.exit(1);
  }
}

async function checkUser() {
    const email = process.env.CHECK_USER_EMAIL;
    if (!email) {
        console.error("CHECK_USER_EMAIL environment variable is required.");
        process.exit(1);
    }
    console.log(`Verificando usuário...`);
    
    try {
        const user = await admin.auth().getUserByEmail(email);
        console.log('✅ Usuário encontrado no Auth:');
        console.log(`   UID: ${user.uid}`);
        
        const db = admin.firestore();
        const userDoc = await db.collection('users').doc(user.uid).get();
        
        if (userDoc.exists) {
            console.log('✅ Documento de usuário encontrado no Firestore:');
            console.log(`   Role: ${userDoc.data().role}`);
        } else {
            console.log('❌ Documento de usuário NÃO encontrado no Firestore.');
        }

    } catch (error) {
        console.error('❌ Erro ao buscar usuário:', error.code, error.message);
    }
}

checkUser();
