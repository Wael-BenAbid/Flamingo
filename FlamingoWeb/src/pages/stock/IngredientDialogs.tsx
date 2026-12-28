import { useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { toast } from '@/components/ui/feedback';
import { FormDialog } from '@/components/ui/form-dialog';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { NumberField } from '@/components/ui/number-field';
import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/context/AuthContext';
import { parseAmount } from '@/lib/amount';
import { logAudit } from '@/lib/auditLogger';
import { db } from '@/lib/firebase';
import { bySection, difference, expectedTotal, lineTotal, paidTotal, perGuest, quantityText, sectionOf, SECTIONS, UNITS, type Ingredient, type Purchase, type SectionId } from '@/lib/ingredients';
import { localDay } from '@/lib/local-day';
import { normalizeKey } from '@/lib/menu';
import { dtText } from '@/lib/money';
import { cn } from '@/lib/utils';

const typed = (value?: number) => (value ? String(value).replace('.', ',') : '');
/** An empty box means 0; null when what is typed is not a number. */
const amount = (text: string) => (text.trim() ? parseAmount(text) : 0);

export function IngredientDialog({ ingredient, ingredients, onClose }: {
  ingredient: Ingredient | null;
  ingredients: Ingredient[];
  onClose: () => void;
}) {
  const { user, role } = useAuth();
  const [name, setName] = useState(ingredient?.name ?? '');
  const [section, setSection] = useState<SectionId>(ingredient ? sectionOf(ingredient) : 'khodhar');
  const [unit, setUnit] = useState(ingredient?.unit ?? UNITS[0]);
  const [price, setPrice] = useState(typed(ingredient?.price));
  const [minimum, setMinimum] = useState(typed(ingredient?.minimum));
  const [counted, setCounted] = useState('');
  const [portion, setPortion] = useState(typed(ingredient?.portion));
  const [guests, setGuests] = useState(String(ingredient?.portionGuests || 4));

  const values = { price: amount(price), minimum: amount(minimum), portion: amount(portion), portionGuests: amount(guests) };
  const start = amount(counted);
  const problem = !name.trim() ? "Donnez un nom à l'ingrédient."
    : ingredients.some((i) => i.id !== ingredient?.id && normalizeKey(i.name) === normalizeKey(name)) ? 'Cet ingrédient existe déjà.'
    : !values.price ? 'Entrez le prix habituel.'
    : values.minimum === null || start === null ? 'Vérifiez les quantités.'
    : values.portion === null ? 'Vérifiez la quantité par client.'
    : values.portion > 0 && !values.portionGuests ? 'Pour combien de clients ?'
    : null;
  const each = perGuest({ portion: values.portion ?? 0, portionGuests: values.portionGuests ?? 0 });

  const save = async () => {
    const data = {
      name: name.trim(), section, unit, price: values.price ?? 0, minimum: values.minimum ?? 0,
      portion: values.portion ?? 0, portionGuests: values.portionGuests || 4, updatedAt: serverTimestamp(),
    };
    let id = ingredient?.id;
    if (id) await updateDoc(doc(db, 'ingredients', id), data);
    else {
      id = (await addDoc(collection(db, 'ingredients'), {
        ...data, counted: start ?? 0, countedDay: localDay(), countedAt: serverTimestamp(), createdAt: serverTimestamp(),
      })).id;
    }
    void logAudit(user, role, ingredient ? 'update-ingredient' : 'create-ingredient', {
      collection: 'ingredients', documentId: id, details: { name: data.name, amount: data.price },
    });
    toast.success(ingredient ? 'Ingrédient enregistré' : 'Ingrédient ajouté', data.name);
  };

  return (
    <FormDialog title={ingredient ? "Modifier l'ingrédient" : 'Nouvel ingrédient'} problem={problem} saveLabel={ingredient ? 'Enregistrer' : 'Ajouter'} onSave={save} onClose={onClose}>
      {(tried) => (
        <>
          <TextField label="Nom" maxLength={60} placeholder="Felfel, batata, dela3…" value={name} invalid={tried && !name.trim()} onChange={(event) => setName(event.target.value)} />
          <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ingredient-section">Catégorie</Label>
              <NativeSelect id="ingredient-section" value={section} onChange={(event) => setSection(event.target.value as SectionId)}>
                {SECTIONS.map(({ id, name: label, about }) => <option key={id} value={id}>{`${label} (${about})`}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ingredient-unit">Acheté par</Label>
              <NativeSelect id="ingredient-unit" value={unit} onChange={(event) => setUnit(event.target.value)}>
                {[...new Set([...UNITS, unit])].map((u) => <option key={u} value={u}>{u}</option>)}
              </NativeSelect>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label={`Prix habituel (1 ${unit})`} unit="DT" value={price} invalid={tried && !values.price} onChange={setPrice} />
            <NumberField label="Prévenir en dessous de" unit={unit} value={minimum} invalid={tried && values.minimum === null} onChange={setMinimum} />
          </div>
          {!ingredient && <NumberField label="Quantité déjà en stock" unit={unit} value={counted} invalid={tried && start === null} onChange={setCounted} />}
          <fieldset className="space-y-2 rounded-2xl bg-muted/60 p-4">
            <legend className="sr-only">Consommation des clients</legend>
            <p className="text-sm font-semibold text-foreground">Consommation des clients</p>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Quantité" unit={unit} value={portion} invalid={tried && values.portion === null} onChange={setPortion} />
              <NumberField label="Pour combien de clients" value={guests} invalid={tried && !!values.portion && !values.portionGuests} onChange={setGuests} />
            </div>
            <p className="text-xs text-muted-foreground">
              {each > 0 ? `40 clients arrivés = ${quantityText(each * 40, unit)} en moins.` : 'Laissez vide si cela ne dépend pas du nombre de clients.'}
            </p>
          </fieldset>
        </>
      )}
    </FormDialog>
  );
}

/** The real quantity, weighed. Everything is worked out again from it. */
export function CountDialog({ ingredient, left, onClose }: { ingredient: Ingredient; left: number; onClose: () => void }) {
  const { user, role } = useAuth();
  const [value, setValue] = useState('');
  const counted = value.trim() ? parseAmount(value) : null;
  const save = async () => {
    await updateDoc(doc(db, 'ingredients', ingredient.id), {
      counted: counted ?? 0, countedDay: localDay(), countedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    void logAudit(user, role, 'count-ingredient', {
      collection: 'ingredients', documentId: ingredient.id,
      details: { name: ingredient.name, estimated: `prévu ${quantityText(left, ingredient.unit)}`, counted: `compté ${quantityText(counted ?? 0, ingredient.unit)}` },
    });
    toast.success('Quantité corrigée', `${ingredient.name} : ${quantityText(counted ?? 0, ingredient.unit)}`);
  };
  return (
    <FormDialog
      title={`Compter : ${ingredient.name}`}
      description={`L'application prévoit ${quantityText(left, ingredient.unit)}. Comptez le matin, avant les achats et l'arrivée des clients.`}
      problem={counted === null ? 'Entrez la quantité comptée.' : null}
      saveLabel="Enregistrer"
      onSave={save}
      onClose={onClose}
    >
      {(tried) => <NumberField autoFocus label="Quantité réelle" unit={ingredient.unit} value={value} invalid={tried && counted === null} onChange={setValue} />}
    </FormDialog>
  );
}

/** The shopping of a morning: quantities, then what was really paid. */
export function PurchaseDialog({ purchase, ingredients, today, onClose }: {
  purchase: Purchase | null;
  ingredients: Ingredient[];
  today: string;
  onClose: () => void;
}) {
  const { user, role } = useAuth();
  // A purchase keeps the prices of its day, and the ingredients deleted since.
  const [rows] = useState(() => {
    const old = purchase?.lines ?? [];
    const known = ingredients.filter((i) => !old.some((l) => l.ingredientId === i.id));
    return [...old.map((l) => ({ ...l })), ...known.map((i) => ({ ingredientId: i.id, name: i.name, section: sectionOf(i), unit: i.unit, price: i.price, quantity: 0 }))]
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  });
  const [quantities, setQuantities] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.ingredientId, typed(r.quantity)])));
  const [date, setDate] = useState(purchase?.date ?? today);
  const [paid, setPaid] = useState<Partial<Record<SectionId, string>>>(() => Object.fromEntries(SECTIONS.map(({ id }) => [id, typed(purchase?.paidBy?.[id])])));
  const [note, setNote] = useState(purchase?.note ?? '');

  const bad = rows.filter((r) => amount(quantities[r.ingredientId]) === null);
  const lines = rows.map((r) => ({ ...r, quantity: amount(quantities[r.ingredientId]) ?? 0 })).filter((l) => l.quantity > 0);
  const expected = expectedTotal(lines);
  // One total for each shop where something was bought.
  const shops = bySection(lines).map(({ items, ...shop }) => ({ ...shop, expected: expectedTotal(items), paid: parseAmount(paid[shop.id] ?? '') }));
  const missing = shops.find((shop) => !shop.paid);
  const total = paidTotal(shops.map((shop) => ({ paid: shop.paid ?? 0 })));
  const gap = difference({ paid: total, expected });
  const problem = bad.length > 0 ? `Vérifiez la quantité : ${bad[0].name}.`
    : lines.length === 0 ? "Entrez la quantité d'au moins un ingrédient."
    : missing ? `Entrez le total payé : ${missing.name}.`
    : !date || date > today ? "La date ne peut pas être après aujourd'hui."
    : null;

  const save = async () => {
    const data = { date, lines, expected, paid: total, paidBy: Object.fromEntries(shops.map((shop) => [shop.id, shop.paid ?? 0])), note: note.trim(), updatedAt: serverTimestamp() };
    let id = purchase?.id;
    if (id) await updateDoc(doc(db, 'purchases', id), data);
    else {
      id = (await addDoc(collection(db, 'purchases'), {
        ...data, addedBy: user?.displayName || user?.email || 'Inconnu', addedByUid: user?.uid ?? '', createdAt: serverTimestamp(),
      })).id;
    }
    void logAudit(user, role, purchase ? 'update-purchase' : 'create-purchase', {
      collection: 'purchases', documentId: id, details: { date, total, ...(purchase ? { before: `avant ${dtText(purchase.paid)}` } : {}) },
    });
    toast.success(purchase ? 'Achat modifié' : 'Achat enregistré', dtText(total));
  };

  return (
    <FormDialog className="sm:max-w-lg" title={purchase ? "Modifier l'achat" : 'Achats du matin'} description="Mettez les quantités. Laissez vide ce qui n'a pas été acheté." problem={problem} saveLabel="Enregistrer" onSave={save} onClose={onClose}>
      {(tried) => (
        <>
          <TextField label="Jour" type="date" max={today} value={date} onChange={(event) => setDate(event.target.value)} />
          {bySection(rows).map(({ id, name, about, items }) => {
            const shop = shops.find((s) => s.id === id);
            const more = shop?.paid ? difference({ paid: shop.paid, expected: shop.expected }) : 0;
            return (
              <section key={id} aria-label={name} className="overflow-hidden rounded-2xl border border-border/70">
                <h3 className="bg-muted/60 px-4 py-2.5 font-heading text-sm font-bold text-foreground">{name} <span className="font-sans text-xs font-medium text-muted-foreground">{about}</span></h3>
                <ul className="divide-y divide-border/70">
                {items.map((row) => {
                  const quantity = amount(quantities[row.ingredientId]);
                  return (
                    <li key={row.ingredientId} className="flex items-center gap-3 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">{row.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {dtText(row.price)} / {row.unit}{quantity ? <span className="font-semibold text-foreground"> = {dtText(lineTotal({ ...row, quantity }))}</span> : null}
                        </p>
                      </div>
                      <div className="relative w-28 shrink-0">
                        <input
                          inputMode="decimal"
                          autoComplete="off"
                          aria-label={`${row.name}, en ${row.unit}`}
                          aria-invalid={quantity === null}
                          value={quantities[row.ingredientId]}
                          onChange={(event) => setQuantities((q) => ({ ...q, [row.ingredientId]: event.target.value }))}
                          className="h-11 w-full rounded-xl border border-input bg-card pl-3 pr-14 font-heading text-base font-semibold text-foreground outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-ring/15 aria-[invalid=true]:border-error"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground" aria-hidden="true">{row.unit}</span>
                      </div>
                    </li>
                  );
                })}
                </ul>
                {shop && (
                  <div className="space-y-2 border-t border-border/70 bg-muted/60 p-4">
                    <NumberField label={`Total payé, ${name}`} unit="DT" value={paid[id] ?? ''} invalid={tried && !shop.paid} onChange={(value) => setPaid((all) => ({ ...all, [id]: value }))} />
                    <p className="text-xs text-muted-foreground">
                      Prévu : <span className="font-semibold text-foreground">{dtText(shop.expected)}</span>
                      {shop.paid ? <span className={cn('font-semibold', more > 0 ? 'text-warning-ink' : 'text-success-ink')}>{more === 0 ? ', comme prévu' : more > 0 ? `, ${dtText(more)} de plus` : `, ${dtText(-more)} de moins`}</span> : null}
                    </p>
                  </div>
                )}
              </section>
            );
          })}
          <div className="rounded-2xl bg-primary-soft p-4 text-primary-ink">
            <p className="flex items-baseline justify-between text-sm font-semibold">
              Total payé <output className="font-heading text-2xl font-bold">{dtText(total)}</output>
            </p>
            <p className="mt-1 text-xs">
              {`Prévu : ${dtText(expected)}`}{shops.length > 0 && !missing && (gap === 0 ? ', exactement.' : gap > 0 ? `, ${dtText(gap)} de plus.` : `, ${dtText(-gap)} de moins.`)}
            </p>
          </div>
          <TextField label="Remarque (facultatif)" maxLength={200} placeholder="Prix en hausse, marché fermé…" value={note} onChange={(event) => setNote(event.target.value)} />
        </>
      )}
    </FormDialog>
  );
}
