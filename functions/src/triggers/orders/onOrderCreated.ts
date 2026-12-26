import * as functions from 'firebase-functions/v1';

export const onOrderCreated = functions.firestore
  .document('table_orders/{orderId}')
  .onCreate(async (snap, _context) => {
    const orderData = snap.data();
    
    if (orderData.items && orderData.items.length > 0) {
      for (const _item of orderData.items) {
        console.log(`New order created: ${orderData.table_number} (${orderData.id})`);
      }
    }

    console.log(`New order created for table ${orderData.table_number}`);
  });