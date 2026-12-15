import * as admin from 'firebase-admin';

const db = admin.firestore();

export { db };
export { admin };

// Helper to get current timestamp
export const serverTimestamp = () => admin.firestore.FieldValue.serverTimestamp();

// Helper to convert to milliseconds timestamp
export const toTimestamp = (date: Date = new Date()) => admin.firestore.Timestamp.fromDate(date);

// Helper for batch operations
export function createBatch() {
  return admin.firestore().batch();
}

// Helper to get document reference
export function docRef(collection: string, id: string) {
  return admin.firestore().collection(collection).doc(id);
}

// Helper to get collection reference
export function colRef(collection: string) {
  return admin.firestore().collection(collection);
}