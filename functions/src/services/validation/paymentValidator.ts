import { getFirestore } from 'firebase-admin/firestore';

export interface ValidatedItem {
  item_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  validatedPrice: number;
  referencePrice: number;
}

export interface ValidatedPaymentItems {
  errors: string[];
  validatedItems: ValidatedItem[];
}

export async function validatePaymentPrices(
  items: any[],
  _tableLabel: string
): Promise<{ errors: string[]; validatedItems: ValidatedItem[] }> {
  const errors: string[] = [];
  const validatedItems: ValidatedItem[] = [];

  for (const item of items) {
    if (!item.item_id || !item.name || typeof item.quantity !== 'number' || typeof item.unit_price !== 'number') {
      errors.push(`Article invalide: ${item.name || 'sans nom'}`);
      continue;
    }

    if (item.quantity <= 0) {
      errors.push(`Quantité invalide pour ${item.name}`);
      continue;
    }

    const menuItemSnap = await getFirestore().collection('menu_items').doc(item.item_id).get();
    if (!menuItemSnap.exists) {
      errors.push(`Article introuvable dans le menu: ${item.name} (${item.item_id})`);
      continue;
    }

    const menuItem = menuItemSnap.data();
    if (!menuItem) {
      errors.push(`Article introuvable dans le menu: ${item.name} (${item.item_id})`);
      continue;
    }
    const sellPrice = menuItem.price ?? menuItem.sellPrice ?? menuItem.unitPrice ?? 0;
    const maxAllowedPrice = sellPrice * 1.2;

    if (item.unit_price > maxAllowedPrice) {
      errors.push(`Prix dépassé pour ${item.name}: ${item.unit_price} DT > max autorisé ${maxAllowedPrice.toFixed(2)} DT (prix de base: ${sellPrice} DT)`);
      continue;
    }

    if (item.unit_price < 0) {
      errors.push(`Prix négatif pour ${item.name}`);
      continue;
    }

    validatedItems.push({
      ...item,
      validatedPrice: item.unit_price,
      referencePrice: sellPrice,
    });
  }

  return { errors, validatedItems };
}

export function validateDiscount(discountPercent: number): string | null {
  if (![0, 5, 10, 15, 20].includes(discountPercent)) {
    return `Remise non autorisée: ${discountPercent}% (valeurs permises: ${[0, 5, 10, 15, 20].join(', ')}%)`;
  }
  return null;
}