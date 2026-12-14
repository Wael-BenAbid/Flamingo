export const ALLOWED_DISCOUNT_PERCENTS = [0, 5, 10, 15, 20] as const;

export const ORDER_STATUSES = [
  'pending',
  'preparing',
  'ready',
  'paid',
  'served',
  'cancelled',
] as const;

export const RESERVATION_STATUSES = [
  'pending',
  'confirmed',
  'checked-in',
  'cancelled',
  'absent',
] as const;

export const PAYMENT_METHODS_POS = [
  'cash',
  'card',
  'voucher',
  'mobile',
  'other',
] as const;

export const INVENTORY_CATEGORIES = [
  'Boissons',
  'Nourriture',
  'Glaces',
  'Produits nettoyage',
  'Autres',
] as const;

export const WORKER_CATEGORIES = [
  'Responsable',
  'Serveur',
  'Cuisinier',
  'Barman',
] as const;

export const ORDER_STATUSES_KITCHEN = [
  'pending',
  'preparing',
  'inProgress',
  'ready',
  'served',
] as const;

export const KITCHEN_CATEGORIES = [
  'cuisine',
  'bar',
] as const;

export const PAYMENT_METHODS = [
  'cash',
  'transfer',
  'check',
  'card',
  'voucher',
  'mobile',
] as const;

export const SALES_SOURCES = [
  'table_payment',
  'walkin_payment',
  'walkin_entry',
  'table_adjustment',
  'reservation_payment',
  'table_adjustment',
] as const;