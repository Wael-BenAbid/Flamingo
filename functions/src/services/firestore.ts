import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';

const db = getFirestore();

export { db };

// Helper to get current timestamp
export const serverTimestamp = () => FieldValue.serverTimestamp();

// Helper to convert to milliseconds timestamp
export const toTimestamp = (date: Date = new Date()) => Timestamp.fromDate(date);

// Helper for batch operations
export function createBatch() {
  return getFirestore().batch();
}

// Helper to get document reference
export function docRef(collection: string, id: string) {
  return getFirestore().collection(collection).doc(id);
}

// Helper to get collection reference
export function colRef(collection: string) {
  return getFirestore().collection(collection);
}