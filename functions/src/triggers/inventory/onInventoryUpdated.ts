import * as functions from 'firebase-functions/v1';

export const onInventoryUpdated = functions.firestore
  .document('inventory/{productId}')
  .onUpdate(async (change, _context) => {
    const before = change.before.data();
    const after = change.after.data();
    
    // Check if stock went below minimum
    const beforeStock = before.stockQuantity ?? before.quantity ?? 0;
    const afterStock = after.stockQuantity ?? after.quantity ?? 0;
    const minStock = after.minStock ?? after.minimumStock ?? 0;
    
    if (beforeStock > minStock && afterStock <= minStock) {
      // Stock went below minimum - could send notification
      console.warn(`Low stock alert: ${after.name} (${afterStock} remaining, min: ${minStock})`);
      
      // Could send push notification to responsible/admin here
      // await sendLowStockNotification(after.name, afterStock, minStock);
    }
    
    // Log stock changes
    if (beforeStock !== afterStock) {
      console.log(`Stock updated for ${after.name}: ${beforeStock} -> ${afterStock}`);
    }
  });