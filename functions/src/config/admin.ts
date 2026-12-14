import * as functions from 'firebase-functions';
const DEFAULT_ADMIN_EMAILS = [
  'waelbenabid1@gmail.com',
  'abidos.games@gmail.com',
  'admin@gmail.com',
];

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map((value) => value.trim().toLowerCase())
  .filter(Boolean);

export const ALLOWED_ADMIN_EMAILS = ADMIN_EMAILS.length > 0 ? ADMIN_EMAILS : DEFAULT_ADMIN_EMAILS;

export function isAllowedAdminEmail(email: string): boolean {
  return ALLOWED_ADMIN_EMAILS.includes((email || '').trim().toLowerCase());
}

export function assertAllowedAdminEmail(email: string): void {
  if (!isAllowedAdminEmail(email)) {
    throw new functions.https.HttpsError(
      'permission-denied',
      'Caller is not allowed to access staff accounts'
    );
  }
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