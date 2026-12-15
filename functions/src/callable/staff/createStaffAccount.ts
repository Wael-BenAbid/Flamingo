import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { assertAllowedAdminEmail } from '../../config/admin';
import { resolveStaffRole } from '../../utils/roleUtils';
import { generateTemporaryPassword } from '../../utils/passwordUtils';
import { mapErrorToHttpsError } from '../../utils/errors';

async function createStaffAccountCore(data: any, createdByUid: string) {
  const { email, displayName, role, category, password: providedPassword } = data || {};

  if (!email || typeof email !== 'string') {
    throw new functions.https.HttpsError('invalid-argument', 'Invalid or missing `email`');
  }

  const password = typeof providedPassword === 'string' && providedPassword.trim()
    ? providedPassword.trim()
    : generateTemporaryPassword();

  try {
    const resolvedRole = resolveStaffRole({ role, category }, 'none');

    const userRecord = await admin.auth().createUser({
      email: email.trim(),
      password,
      displayName: typeof displayName === 'string' ? displayName.trim() : undefined,
      emailVerified: false,
    });

    await admin.auth().setCustomUserClaims(userRecord.uid, { role: resolvedRole });

    await admin.firestore().collection('workers').doc(userRecord.uid).set({
      uid: userRecord.uid,
      email: email.trim(),
      fullName: typeof displayName === 'string' ? displayName.trim() : null,
      category: typeof category === 'string' ? category : null,
      role: resolvedRole,
      active: true,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      createdBy: createdByUid || null,
    });

    return {
      uid: userRecord.uid,
      email: email.trim(),
      password,
    };
  } catch (error) {
    console.error('createStaffAccount error', error);
    throw mapErrorToHttpsError(error);
  }
}

export const createStaffAccount = functions.https.onCall(async (data, context) => {
  if (!context.auth || !context.auth.token || !context.auth.token.email) {
    throw new functions.https.HttpsError('unauthenticated', 'Authentication required');
  }

  assertAllowedAdminEmail(context.auth.token.email);
  return createStaffAccountCore(data, context.auth.uid);
});