import * as functions from 'firebase-functions/v1';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { assertStaffRole } from '../../config/admin';
import { validatePaymentPrices } from '../../services/validation/paymentValidator';
import { validateEntryPrice } from '../../services/validation/entryValidator';
import { validateDiscount } from '../../utils/validators';

const db = getFirestore();

export const validateAndProcessPayment = functions.https.onCall(async (data, context) => {
  const auth = assertStaffRole(context, ['serveur', 'responsable', 'admin']);

  const {
    tableLabel,
    reservationId,
    orderId,
    items = [],
    adults = 0,
    children = 0,
    adultPrice = 0,
    childPrice = 0,
    discountPercent = 0,
    discountAmount = 0,
    finalTotal = 0,
    remarque = '',
    customAdultPrice,
    customChildPrice,
    adjustedOrderTotal,
    adjustedItems,
  } = data || {};

  if (!tableLabel || typeof tableLabel !== 'string') {
    throw new functions.https.HttpsError('invalid-argument', 'Table label requis');
  }

  const discountError = validateDiscount(discountPercent);
  if (discountError) {
    throw new functions.https.HttpsError('invalid-argument', discountError);
  }

  const { errors: itemErrors, validatedItems } = await validatePaymentPrices(items, tableLabel);
  if (itemErrors.length > 0) {
    throw new functions.https.HttpsError('invalid-argument', itemErrors.join('; '));
  }

  const { errors: entryErrors } = await validateEntryPrice(tableLabel, adults, children, adultPrice, childPrice);
  if (entryErrors.length > 0) {
    throw new functions.https.HttpsError('invalid-argument', entryErrors.join('; '));
  }

  const reservationTotal = adultPrice * adults + childPrice * children;
  const orderTotal = validatedItems.reduce((sum, item) => sum + item.validatedPrice * item.quantity, 0);
  const subtotal = reservationTotal + orderTotal;
  const expectedDiscountAmount = Math.round(subtotal * discountPercent) / 100;
  const expectedFinalTotal = subtotal - expectedDiscountAmount;

  if (Math.abs(discountAmount - expectedDiscountAmount) > 0.01) {
    throw new functions.https.HttpsError('invalid-argument', `Montant remise incohérent: attendu ${expectedDiscountAmount.toFixed(2)}, reçu ${discountAmount.toFixed(2)}`);
  }

  if (Math.abs(finalTotal - expectedFinalTotal) > 0.01) {
    throw new functions.https.HttpsError('invalid-argument', `Total final incohérent: attendu ${expectedFinalTotal.toFixed(2)}, reçu ${finalTotal.toFixed(2)}`);
  }

  const now = FieldValue.serverTimestamp();
  const todayStr = new Date().toISOString().split('T')[0];
  const batch = db.batch();

  for (const item of validatedItems) {
    const ref = db.collection('sales').doc();
    batch.set(ref, {
      productName: item.name,
      productId: item.item_id,
      quantity: item.quantity,
      unitSellPrice: item.validatedPrice,
      unitBuyPrice: 0,
      totalPrice: item.validatedPrice * item.quantity,
      totalCost: 0,
      date: todayStr,
      source: 'table_payment',
      tableLabel,
      tableOrderId: orderId || '',
      createdAt: now,
    });
  }

  const soldTotal = validatedItems.reduce((sum, item) => sum + item.validatedPrice * item.quantity, 0);
  const orderAdjustment = (adjustedOrderTotal || orderTotal) - soldTotal;
  if (Math.abs(orderAdjustment) > 0.009) {
    const ref = db.collection('sales').doc();
    batch.set(ref, {
      productName: `Ajustement commande — ${tableLabel}`,
      productId: 'table-adjustment',
      quantity: 1,
      unitSellPrice: orderAdjustment,
      unitBuyPrice: 0,
      totalPrice: orderAdjustment,
      totalCost: 0,
      date: todayStr,
      source: 'table_adjustment',
      tableLabel,
      tableOrderId: orderId || '',
      createdAt: now,
    });
  }

  if (reservationTotal > 0) {
    const ref = db.collection('sales').doc();
    batch.set(ref, {
      productName: `Entrée (${tableLabel})`,
      productId: 'walkin-entry',
      quantity: 1,
      unitSellPrice: reservationTotal,
      unitBuyPrice: 0,
      totalPrice: reservationTotal,
      totalCost: 0,
      date: todayStr,
      source: 'walkin_entry',
      tableLabel,
      adults,
      children,
      createdAt: now,
    });
  }

  if (discountAmount > 0.009) {
    const ref = db.collection('sales').doc();
    batch.set(ref, {
      productName: `Remise ${discountPercent}% — ${tableLabel}`,
      productId: 'table-adjustment',
      quantity: 1,
      unitSellPrice: -discountAmount,
      unitBuyPrice: 0,
      totalPrice: -discountAmount,
      totalCost: 0,
      date: todayStr,
      source: 'table_adjustment',
      tableLabel,
      tableOrderId: orderId || '',
      createdAt: now,
    });
  }

  const itemsToSave = adjustedItems && adjustedItems.length > 0 ? adjustedItems : items;
  const orderPayload = {
    status: 'paid',
    paidAt: now,
    updated_at: now,
    grandTotal: finalTotal,
    discountPercent,
    discountAmount,
    remarque: remarque.trim(),
    customAdultPrice: customAdultPrice ?? adultPrice,
    customChildPrice: customChildPrice ?? childPrice,
    adjustedOrderTotal: adjustedOrderTotal ?? orderTotal,
    items: itemsToSave.map((i: any) => ({
      item_id: i.item_id,
      name: i.name,
      quantity: i.quantity,
      unit_price: i.unit_price,
      notes: i.notes || '',
    })),
    adults,
    children,
    clientName: '',
  };

  if (orderId) {
    batch.update(db.collection('table_orders').doc(orderId), orderPayload);
  } else if (reservationId) {
    const orderRef = db.collection('table_orders').doc();
    batch.set(orderRef, {
      ...orderPayload,
      table_number: tableLabel,
      server_id: auth.uid,
      server_name: auth.token.name || auth.token.email || 'Staff',
      total_price: finalTotal,
      created_at: now,
      source: 'reservation_payment',
    });
  }

  if (reservationId) {
    batch.update(db.collection('reservations').doc(reservationId), {
      paidAt: now,
      grandTotal: finalTotal,
    });
  }

  await batch.commit();

  return { success: true, tableLabel, finalTotal, validatedItems: validatedItems.length };
});