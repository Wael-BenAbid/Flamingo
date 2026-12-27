/** What someone typed as a number: "12,5" and "12.5" are the same. null when it cannot be used. */
export function parseAmount(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(value) && value >= 0 ? value : null;
}
