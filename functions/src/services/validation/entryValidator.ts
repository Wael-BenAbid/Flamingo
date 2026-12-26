import { QuerySnapshot, getFirestore } from 'firebase-admin/firestore';

export interface EntryValidationResult {
  errors: string[];
  position: any;
}

export async function validateEntryPrice(
  tableLabel: string,
  _adults: number,
  _children: number,
  adultPrice: number,
  childPrice: number
): Promise<{ errors: string[]; position: any }> {
  let positionSnap: QuerySnapshot | null = null;

  const parts = tableLabel.split(' ');
  if (parts.length >= 2) {
    const positionType = parts.slice(0, -1).join(' ');
    const countStr = parts[parts.length - 1];
    const count = countStr ? parseInt(countStr, 10) : 1;
    positionSnap = await getFirestore()
      .collection('positions')
      .where('type', '==', positionType)
      .where('count', '>=', count || 1)
      .limit(1)
      .get();
  }

  if (!positionSnap || positionSnap.empty) {
    return { errors: ['Position introuvable pour la table'], position: null };
  }

  const positionDoc = positionSnap.docs[0];
  const position = positionDoc ? positionDoc.data() : null;
  if (!position) {
    return { errors: ['Position introuvable pour la table'], position: null };
  }
  const maxAdultPrice = (position.price || 0) * 1.2;
  const maxChildPrice = ((position.childPrice || (position.price || 0) * 0.5)) * 1.2;

  if (adultPrice > maxAdultPrice) {
    return { errors: [`Prix adulte dépassé: ${adultPrice} DT > max ${maxAdultPrice.toFixed(2)} DT`], position: null };
  }
  if (childPrice > maxChildPrice) {
    return { errors: [`Prix enfant dépassé: ${childPrice} DT > max ${maxChildPrice.toFixed(2)} DT`], position: null };
  }

  return { errors: [], position };
}