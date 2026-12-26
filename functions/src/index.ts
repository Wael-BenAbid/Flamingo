import { initializeApp } from 'firebase-admin/app';

initializeApp();

// Import and export callable functions
export { createStaffAccount } from './callable/staff/createStaffAccount';
export { updateStaffAccount } from './callable/staff/updateStaffAccount';
export { validateAndProcessPayment } from './callable/payments/validateAndProcessPayment';
export { voidPayment } from './callable/payments/voidPayment';

// Import and export triggers
export { onWorkerCreated } from './triggers/workers/onWorkerCreated';
export { onOrderCreated } from './triggers/orders/onOrderCreated';
export { onInventoryUpdated } from './triggers/inventory/onInventoryUpdated';

// Export services for testing
export { validatePaymentPrices } from './services/validation/paymentValidator';
export { validateEntryPrice } from './services/validation/entryValidator';
export { calculateDiscountAmount } from './services/pricing/discountCalculator';