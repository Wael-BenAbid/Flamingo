import * as functions from 'firebase-functions/v1';
import { getFirestore } from 'firebase-admin/firestore';

/** Same rule as firestore.rules: the owner is the account with an owners/{uid} document. */
export async function assertOwner(context: functions.https.CallableContext): Promise<string> {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Authentication required');
  }
  const owner = await getFirestore().collection('owners').doc(context.auth.uid).get();
  if (!owner.exists) {
    throw new functions.https.HttpsError('permission-denied', 'Only the owner manages staff accounts');
  }
  return context.auth.uid;
}

export function assertStaffRole(context: any, allowedRoles: string[]): any {
  if (!context.auth || !context.auth.token) {
    throw new functions.https.HttpsError(
      'unauthenticated',
      'Authentication required'
    );
  }
  const role = context.auth.token.role;
  if (!allowedRoles.includes(role)) {
    throw new functions.https.HttpsError(
      'permission-denied',
      'Insufficient role for payment operations'
    );
  }
  return context.auth;
}