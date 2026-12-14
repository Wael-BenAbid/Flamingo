import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { assertAllowedAdminEmail } from '../../config/admin';
import { resolveStaffRole } from '../../utils/roleUtils';
import { mapErrorToHttpsError } from '../../utils/errors';

async function updateStaffAccountCore(data: any) {
  const { uid, email, displayName, role, category, password } = data || {};

  if (!uid || typeof uid !== 'string') {
    throw new functions.https.HttpsError('invalid-argument', 'Invalid or missing `uid`');
  }

  const authUpdate: any = {};
  if (email && typeof email === 'string') authUpdate.email = email.trim();
  if (displayName && typeof displayName === 'string') authUpdate.displayName = displayName.trim();
  if (typeof password === 'string' && password.trim()) authUpdate.password = password.trim();

  try {
    const workerSnapshot = await admin.firestore().collection('workers').where('uid', '==', uid).limit(1).get();
    const workerDoc = workerSnapshot.docs[0];
    const existingWorker = workerDoc ? workerDoc.data() : null;
    const resolvedRole = resolveStaffRole({ role, category }, existingWorker && existingWorker.role);

    if (Object.keys(authUpdate).length > 0) {
      await admin.auth().updateUser(uid, authUpdate);
    }

    if (resolvedRole) {
      await admin.auth().setCustomUserClaims(uid, { role: resolvedRole });
    }

    if (workerDoc) {
      await workerDoc.ref.set({
        uid,
        email: email || null,
        fullName: displayName || null,
        category: typeof category === 'string' ? category : existingWorker?.category || null,
        role: resolvedRole,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        active: true,
      }, { merge: true });
    } else {
      await admin.firestore().collection('workers').doc(uid).set({
        uid,
        email: email || null,
        fullName: displayName || null,
        category: typeof category === 'string' ? category : null,
        role: resolvedRole,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        active: true,
      }, { merge: true });
    }

    return {
      uid,
      email: email || null,
      displayName: displayName || null,
      role: resolvedRole,
    };
  } catch (error) {
    console.error('updateStaffAccount error', error);
    throw mapErrorToHttpsError(error);
  }
}

export const updateStaffAccount = functions.https.onCall(async (data, context) => {
  if (!context.auth || !context.auth.token || !context.auth.token.email) {
    throw new functions.https.HttpsError('unauthenticated', 'Authentication required');
  }

  assertAllowedAdminEmail(context.auth.token.email);
  return updateStaffAccountCore(data);
});