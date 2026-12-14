import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

const db = admin.firestore();

export const onWorkerCreated = functions.firestore
  .document('workers/{workerId}')
  .onCreate(async (snap, _context) => {
    const workerData = snap.data();
    if (!workerData?.uid) {
      console.warn('Worker created without uid');
      return;
    }
    
    // Create initial attendance record for today
    const today = new Date().toISOString().split('T')[0] ?? '';
    if (!today) return;
    const attendanceRef = db.collection('attendance').doc(`${workerData.uid}_${today}`);
    
    await attendanceRef.set({
      workerId: workerData.uid,
      date: today,
      status: 'off',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // Create initial attendance_months document
    const monthKey = today.substring(0, 7); // YYYY-MM
    const monthRef = db.collection('workers').doc(workerData.uid)
      .collection('attendance_months').doc(monthKey);
    
    await monthRef.set({
      workerId: workerData.uid,
      month: monthKey,
      days: {
        [today.substring(8)]: 'off',
      },
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });

    console.log(`Worker ${workerData.fullName} created with initial attendance records`);
  });