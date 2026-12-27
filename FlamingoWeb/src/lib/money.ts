/**
 * Monetary Utilities — Calculs en centimes (entiers) pour éviter les erreurs de virgule flottante
 * 
 * Tous les montants sont stockés et calculés en **centimes (entiers)**.
 * 1 DT = 1000 millimes = 100 centimes (selon convention tunisienne)
 * 
 * Convention utilisée : **millimes** (1 DT = 1000 millimes) pour précision maximale
 * car les prix peuvent avoir 3 décimales en Tunisie.
 */

// 1 DT = 1000 millimes (standard tunisien)
export const MILLIMES_PER_DT = 1000;

/**
 * Convertit un nombre DT (float) en millimes (entier)
 * Ex: 12.345 DT → 12345 millimes
 */
export function dtToMillimes(dt: number | string): number {
  const value = typeof dt === 'string' ? Number(dt.replace(',', '.')) : dt;
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * MILLIMES_PER_DT);
}

/**
 * Convertit des millimes (entier) en DT (float)
 * Ex: 12345 millimes → 12.345 DT ; avec scale=2 → 12.35
 */
export function millimesToDt(millimes: number, scale = 3): number {
  if (scale >= 3) return millimes / MILLIMES_PER_DT;
  // Arrondi calculé sur l'entier en millimes pour éviter les erreurs de flottant
  const step = 10 ** (3 - Math.max(0, Math.trunc(scale)));
  return (Math.round(millimes / step) * step) / MILLIMES_PER_DT;
}

/**
 * Formate des millimes en string DT avec 3 décimales
 * Ex: 12345 → "12.345 DT"
 */
export function formatMillimes(millimes: number): string {
  const dt = millimesToDt(millimes);
  return `${dt.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} DT`;
}

/**
 * Formate des millimes en string DT avec 2 décimales (pour affichage legacy)
 * Ex: 12345 → "12.35 DT"
 */
export function formatMillimes2Dec(millimes: number): string {
  const dt = millimesToDt(millimes);
  return `${dt.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DT`;
}

/**
 * Addition de montants en millimes
 */
export function addMillimes(...amounts: number[]): number {
  return amounts.reduce((sum, a) => sum + Math.max(0, Math.trunc(a)), 0);
}

/**
 * Multiplication: montant (millimes) × quantité (entier)
 */
export function multiplyMillimes(millimes: number, quantity: number): number {
  return Math.trunc(millimes) * Math.max(0, Math.trunc(quantity));
}

/**
 * Calcul de remise: montant × pourcentage / 100
 * Retourne le montant de la remise en millimes
 */
export function calculateDiscountAmount(subtotalMillimes: number, discountPercent: number): number {
  if (discountPercent <= 0) return 0;
  // (subtotal * discountPercent) / 100 avec arrondi au millime nearest
  return Math.round((subtotalMillimes * discountPercent) / 100);
}

/**
 * Calcule le total net après remise
 */
export function applyDiscount(subtotalMillimes: number, discountPercent: number): { discountAmount: number; finalTotal: number } {
  const discountAmount = calculateDiscountAmount(subtotalMillimes, discountPercent);
  return {
    discountAmount,
    finalTotal: subtotalMillimes - discountAmount,
  };
}

/**
 * Convertit un prix unitaire DT → millimes
 */
export function unitPriceToMillimes(unitPriceDt: number): number {
  return dtToMillimes(unitPriceDt);
}

/**
 * Calcule le total d'une ligne: prix unitaire (millimes) × quantité
 */
export function lineTotalMillimes(unitPriceMillimes: number, quantity: number): number {
  return multiplyMillimes(unitPriceMillimes, quantity);
}

/**
 * Calcule le total d'une commande depuis des lignes (millimes)
 */
export function orderTotalFromLines(lines: Array<{ unitPriceMillimes: number; quantity: number }>): number {
  return lines.reduce((sum, line) => sum + lineTotalMillimes(line.unitPriceMillimes, line.quantity), 0);
}

/**
 * Parse un string DT (ex: "12.345") en millimes
 */
export function parseDtString(dtString: string): number {
  const cleaned = dtString.replace(',', '.').replace(/[^0-9.]/g, '');
  const dt = parseFloat(cleaned);
  return isNaN(dt) ? 0 : dtToMillimes(dt);
}

/**
 * Calcule le total entrée: adultes × prixAdulte + enfants × prixEnfant (tout en millimes)
 */
export function calculateEntryTotal(
  adults: number,
  children: number,
  adultPriceMillimes: number,
  childPriceMillimes: number
): number {
  return addMillimes(
    multiplyMillimes(adultPriceMillimes, adults),
    multiplyMillimes(childPriceMillimes, children)
  );
}

/**
 * Vérifie si deux montants en millimes sont égaux (avec tolérance 1 millime)
 */
export function millimesEqual(a: number, b: number, tolerance = 1): boolean {
  return Math.abs(a - b) <= tolerance;
}

/**
 * Constantes pour les pourcentages de remise autorisés
 */
export const ALLOWED_DISCOUNT_PERCENTS = [0, 5, 10, 15, 20] as const;

/**
 * Valide qu'un pourcentage de remise est autorisé
 */
export function isValidDiscountPercent(percent: number): boolean {
  return (ALLOWED_DISCOUNT_PERCENTS as readonly number[]).includes(percent);
}

/** An amount in DT as people read it: "540 DT", "54,50 DT". */
export const dtText = (amount: number) =>
  `${amount.toLocaleString('fr-FR', Number.isInteger(amount) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 3 })} DT`;
