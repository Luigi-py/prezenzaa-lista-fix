const admin = require('firebase-admin');

// Inicializar Firebase Admin
if (!admin.apps.length) {
  try {
    const serviceAccount = require('../prezenzaa-vlista-firebase-adminsdk-fbsvc-598ec046d2.json');
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
  } catch (error) {
    console.error('Erro ao carregar credenciais:', error.message);
    process.exit(1);
  }
}

const db = admin.firestore();
const CLASS_ID = 'k9LsQqRtZDOM3cGeuFqB';

async function debugClassReports() {
  console.log(`🔍 Debugging Reports for Class: ${CLASS_ID}`);
  
  try {
    // 1. Fetch Class Data
    const classDoc = await db.collection("classes").doc(CLASS_ID).get();
    if (!classDoc.exists) {
        console.log("❌ Class not found");
        return;
    }
    
    const classData = classDoc.data();
    console.log(`✅ Class Found: ${classData.name}`);
    
    const students = classData.students || [];
    console.log(`👥 Students in DB: ${students.length}`);
    
    if (students.length > 0) {
        console.log("   First student:", JSON.stringify(students[0]));
    }

    // 2. Fetch Sessions
    const sessionsSnapshot = await db.collection("sessions")
        .where("classId", "==", CLASS_ID)
        .get();
    
    console.log(`📅 Sessions Found: ${sessionsSnapshot.size}`);
    
    const sessions = sessionsSnapshot.docs.map(doc => doc.data());
    const validSessions = sessions.filter(s => s.status !== "CANCELLED" && s.status !== "VOID");
    console.log(`✅ Valid Sessions: ${validSessions.length}`);

    // 3. Simulate Analytics Calculation
    // We can't import the TS service directly, so I'll replicate the logic simply
    
    const studentStats = students.map(student => {
        let presentCount = 0;
        validSessions.forEach(session => {
            const isPresent = (session.presentStudents || []).includes(student.uid) || 
                              (session.presentStudents || []).includes(student.matricula);
            if (isPresent) presentCount++;
        });
        
        return {
            name: student.name,
            present: presentCount
        };
    });
    
    console.log(`📊 Calculated Stats for ${studentStats.length} students.`);
    
    if (studentStats.length === 0) {
        console.log("⚠️  WARNING: Student Stats array is empty!");
    } else {
        console.log("   First student stat:", JSON.stringify(studentStats[0]));
    }

  } catch (error) {
    console.error("❌ Error:", error);
  }
}

debugClassReports();
