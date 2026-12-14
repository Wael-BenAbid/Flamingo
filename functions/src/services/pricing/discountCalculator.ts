export function calculateDiscountAmount(subtotalMillimes: number, discountPercent: number): number {
  if (discountPercent <= 0) return 0;
  // (subtotal * discountPercent) / 100 avec arrondi au millime nearest
  return Math.round((subtotalMillimes * discountPercent) / 100);
}

export function applyDiscount(subtotalMillimes: number, discountPercent: number): { discountAmount: number; finalTotal: number } {
  const discountAmount = calculateDiscountAmount(subtotalMillimes, discountPercent);
  return {
    discountAmount,
    finalTotal: subtotalMillimes - discountAmount,
  };
}

export function calculateEntryTotal(adults: number, children: number, adultPriceMillimes: number, childPriceMillimes: number): number {
  return (adultPriceMillimes * adults) + (childPriceMillimes * children);
}