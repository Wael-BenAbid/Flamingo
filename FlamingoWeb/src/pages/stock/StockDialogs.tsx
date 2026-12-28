import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Counter } from '@/components/ui/counter';
import { toast } from '@/components/ui/feedback';
import { FormDialog } from '@/components/ui/form-dialog';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { NumberField } from '@/components/ui/number-field';
import { PhotoField } from '@/components/ui/photo-field';
import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { stockLevel } from '@/lib/alerts';
import { parseAmount } from '@/lib/amount';
import { logAudit } from '@/lib/auditLogger';
import { normalizeKey } from '@/lib/menu';
import { dtText } from '@/lib/money';
import { savePhoto, usePhotos } from '@/lib/photos';
import { categoryOf, moveStock, PRODUCT_CATEGORIES, productName, timesPrice, type Product } from '@/lib/stock';

const typed = (value?: number) => (value ? String(value).replace('.', ',') : '');
const whole = (text: string) => {
  const value = parseAmount(text);
  return value !== null && Number.isInteger(value) ? value : null;
};
/** A price may be left empty. */
const price = (text: string) => (text.trim() ? parseAmount(text) : 0);

/** A new product, or changes to one. */
export function ProductDialog({ product, products, startIn, onClose }: {
  product: Product | null;
  products: Product[];
  /** Category on the screen: the one offered for a new product. */
  startIn?: string;
  onClose: () => void;
}) {
  const { user, role } = useAuth();
  const { create, update } = useFirestore();
  const saved = usePhotos()('stock', product?.id ?? '') ?? null;
  /** undefined: left as it is. */
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  // The quantity seen when the window opened: only the difference is written.
  const [before] = useState(product ? stockLevel(product) : { left: 0, minimum: 10 });
  const [name, setName] = useState(product?.name ?? '');
  const [category, setCategory] = useState(product ? categoryOf(product) : startIn ?? PRODUCT_CATEGORIES[0]);
  const [quantity, setQuantity] = useState(product ? String(before.left) : '');
  const [minimum, setMinimum] = useState(String(before.minimum));
  const [buy, setBuy] = useState(typed(product?.buyPrice));
  const [sell, setSell] = useState(typed(product?.sellPrice));

  const count = whole(quantity);
  const threshold = whole(minimum);
  const buyPrice = price(buy);
  const sellPrice = price(sell);
  const problem = !name.trim() ? 'Donnez un nom au produit.'
    : products.some((p) => p.id !== product?.id && normalizeKey(p.name ?? '') === normalizeKey(name)) ? 'Ce produit existe déjà.'
    : count === null ? 'Entrez la quantité, en nombre entier.'
    : threshold === null ? "Entrez le seuil d'alerte, en nombre entier."
    : buyPrice === null || sellPrice === null ? 'Vérifiez les prix.'
    : null;

  const save = async () => {
    const values = { name: name.trim(), category, minStock: threshold ?? 0, buyPrice: buyPrice ?? 0, sellPrice: sellPrice ?? 0 };
    const change = (count ?? 0) - before.left;
    let id = product?.id;
    if (product) {
      await update('inventory', product.id, {
        ...values,
        ...(product.minimumStock === undefined ? {} : { minimumStock: values.minStock }),
        ...(change ? moveStock(product, change) : {}),
      });
    } else {
      id = await create('inventory', { ...values, stockQuantity: count ?? 0 });
    }
    if (id && photo !== undefined) await savePhoto('stock', id, photo).catch(() => toast.warning("La photo n'a pas été enregistrée", 'Le produit, lui, est bien enregistré. Ouvrez-le pour réessayer.'));
    void logAudit(user, role, product ? 'update-product' : 'create-product', {
      collection: 'inventory', documentId: id, details: { name: values.name, ...(product ? {} : { category }) },
    });
    toast.success(product ? 'Produit enregistré' : 'Produit ajouté', values.name);
  };

  return (
    <FormDialog title={product ? 'Modifier le produit' : 'Nouveau produit'} problem={problem} saveLabel={product ? 'Enregistrer' : 'Ajouter'} onSave={save} onClose={onClose}>
      {(tried) => (
        <>
          <TextField label="Nom" maxLength={100} placeholder="Eau minérale 1L, serviettes…" value={name} invalid={tried && !name.trim()} onChange={(event) => setName(event.target.value)} />
          <div className="space-y-1.5">
            <Label htmlFor="product-category">Catégorie</Label>
            <NativeSelect id="product-category" value={category} onChange={(event) => setCategory(event.target.value)}>
              {[...new Set([...PRODUCT_CATEGORIES, category])].map((option) => <option key={option} value={option}>{option}</option>)}
            </NativeSelect>
          </div>
          <PhotoField value={photo === undefined ? saved : photo} onChange={setPhoto} />
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Quantité en stock" value={quantity} invalid={tried && count === null} onChange={setQuantity} />
              <NumberField label="Seuil d'alerte" value={minimum} invalid={tried && threshold === null} onChange={setMinimum} />
            </div>
            <div className="grid grid-cols-4 gap-2" role="group" aria-label="Quantité reçue">
              {[1, 6, 12, 24].map((more) => (
                <Button key={more} type="button" variant="tertiary" className="px-2" aria-label={`Ajouter ${more} à la quantité`} onClick={() => setQuantity(String((count ?? 0) + more))}>+{more}</Button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Prix d'achat" unit="DT" value={buy} invalid={tried && buyPrice === null} onChange={setBuy} />
            <NumberField label="Prix de vente" unit="DT" value={sell} invalid={tried && sellPrice === null} onChange={setSell} />
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">
            {buyPrice && sellPrice ? `Gain par pièce : ${dtText(Math.round((sellPrice - buyPrice) * 1000) / 1000)}` : 'Laissez le prix de vente vide si le produit ne se vend pas.'}
          </p>
        </>
      )}
    </FormDialog>
  );
}

/** A sale without a table: it goes into the report of the day. */
export function SaleDialog({ product, onSell, onClose }: { product: Product; onSell: (quantity: number) => Promise<unknown>; onClose: () => void }) {
  const [quantity, setQuantity] = useState(1);
  const { left } = stockLevel(product);
  return (
    <FormDialog
      title={`Vendre : ${productName(product)}`}
      description={`${dtText(product.sellPrice ?? 0)} pièce, ${left} en stock`}
      problem={quantity > left ? (left > 0 ? `Il n'en reste que ${left}.` : "Il n'en reste plus.") : null}
      saveLabel={`Vendre pour ${dtText(timesPrice(product.sellPrice, quantity))}`}
      className="sm:max-w-sm"
      onSave={() => onSell(quantity)}
      onClose={onClose}
    >
      {() => (
        <div className="space-y-3">
          <Counter label="pièces" large typed min={1} max={Math.max(1, left)} value={quantity} onChange={setQuantity} />
          <p className="text-center text-sm text-muted-foreground">Après la vente, il en restera {Math.max(0, left - quantity)}.</p>
        </div>
      )}
    </FormDialog>
  );
}
