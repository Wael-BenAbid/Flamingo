import * as functions from 'firebase-functions/v1';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { assertOwner } from '../../config/admin';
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

    const userRecord = await getAuth().createUser({
      email: email.trim(),
      password,
      displayName: typeof displayName === 'string' ? displayName.trim() : undefined,
      emailVerified: false,
    });

    await getAuth().setCustomUserClaims(userRecord.uid, { role: resolvedRole });

    await getFirestore().collection('workers').doc(userRecord.uid).set({
      uid: userRecord.uid,
      email: email.trim(),
      fullName: typeof displayName === 'string' ? displayName.trim() : null,
      category: typeof category === 'string' ? category : null,
      role: resolvedRole,
      active: true,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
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
  const ownerUid = await assertOwner(context);
  return createStaffAccountCore(data, ownerUid);
});