import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { assertStaffRole } from '../../config/admin';

const db = admin.firestore();

export const voidPayment = functions.https.onCall(async (data, context) => {
  assertStaffRole(context, ['responsable', 'admin']);

  const { tableLabel, orderId, reservationId } = data || {};

  if (!orderId && !reservationId) {
    throw new functions.https.HttpsError('invalid-argument', 'Order ID ou Reservation ID requis');
  }

  const now = admin.firestore.FieldValue.serverTimestamp();
  const batch = db.batch();

  if (orderId) {
    batch.update(db.collection('table_orders').doc(orderId), {
      status: 'ready',
      paidAt: null,
      voidedAt: now,
      updated_at: now,
    });
  }

  if (reservationId) {
    batch.update(db.collection('reservations').doc(reservationId), {
      paidAt: null,
      grandTotal: null,
    });
  }

  await batch.commit();

  return { success: true, tableLabel };
});