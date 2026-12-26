import * as functions from 'firebase-functions/v1';

export function mapErrorToHttpsError(error: unknown): functions.https.HttpsError {
  if (error instanceof functions.https.HttpsError) {
    return error;
  }

  const err = error as { code?: string; message?: string };
  const code = err.code || '';

  if (code.startsWith('auth/')) {
    if (code === 'auth/email-already-exists') {
      return new functions.https.HttpsError('already-exists', err.message || 'Auth error');
    }

    if (code === 'auth/invalid-password' || code === 'auth/weak-password' || code === 'auth/invalid-email') {
      return new functions.https.HttpsError('invalid-argument', err.message || 'Auth error');
    }

    return new functions.https.HttpsError('internal', err.message || 'Auth error');
  }

  return new functions.https.HttpsError('internal', err.message || 'Unexpected error');
}

export function httpsStatusFromError(error: functions.https.HttpsError): number {
  switch (error.code) {
    case 'unauthenticated':
      return 401;
    case 'permission-denied':
      return 403;
    case 'invalid-argument':
      return 400;
    case 'already-exists':
      return 409;
    case 'not-found':
      return 404;
    case 'failed-precondition':
      return 412;
    default:
      return 500;
  }
}

export function sendHttpError(_req: any, res: any, error: unknown): any {
  const mapped = mapErrorToHttpsError(error);
  const status = httpsStatusFromError(mapped);
  return res.status(status).json({
    error: {
      code: mapped.code,
      message: mapped.message,
    },
  });
}