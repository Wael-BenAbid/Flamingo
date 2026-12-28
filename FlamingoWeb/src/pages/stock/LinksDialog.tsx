import { useEffect, useMemo, useState } from 'react';
import { Link2, Search } from 'lucide-react';
import { toast } from '@/components/ui/feedback';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { parseAmount } from '@/lib/amount';
import { logAudit } from '@/lib/auditLogger';
import { categoryResolver, normalizeKey, sortCategories, type MenuCategory, type RawMenuItem } from '@/lib/menu';
import { productName, type Product } from '@/lib/stock';
import { isShared, suggestProduct, type StockLink } from '@/lib/stock-links';
import { plural } from '@/lib/utils';

interface Choice { productId: string; portions: string; proposed: boolean }

const portionsOf = (text: string) => {
  const value = parseAmount(text);
  return value && Number.isInteger(value) && value <= 1000 ? value : null;
};

/** Tells which product each menu item takes. Likely pairs are proposed; nothing is followed before « Enregistrer ». */
export function LinksDialog({ products, links, onSave, onClose }: {
  products: Product[];
  links: Record<string, StockLink>;
  onSave: (links: Record<string, StockLink>) => Promise<unknown>;
  onClose: () => void;
}) {
  const { subscribe } = useFirestore();
  const { user, role } = useAuth();
  const [categories, setCategories] = useState<MenuCategory[] | null>(null);
  const [items, setItems] = useState<RawMenuItem[] | null>(null);
  const [changed, setChanged] = useState<Record<string, Choice>>({});
  const [search, setSearch] = useState('');

  useEffect(() => {
    const stops = [
      subscribe<MenuCategory>('menu_categories', (list) => setCategories(list.sort(sortCategories))),
      subscribe<RawMenuItem>('menu_items', (list) => setItems(list.filter((i) => i.name?.trim()).sort((a, b) => a.name.localeCompare(b.name, 'fr')))),
    ];
    return () => stops.forEach((stop) => stop());
  }, [subscribe]);

  const first = useMemo(() => {
    const known = new Set(products.map(({ id }) => id));
    const start: Record<string, Choice> = {};
    for (const item of items ?? []) {
      const link = links[item.id];
      const near = link ? null : suggestProduct(item.name, products);
      start[item.id] = link && known.has(link.productId) ? { productId: link.productId, portions: String(link.portions), proposed: false }
        // Sold by the scoop: how many a tub makes is for the person to say.
        : near ? { productId: near.id, portions: isShared(near) ? '' : '1', proposed: true }
        : { productId: '', portions: '1', proposed: false };
    }
    return start;
  }, [items, links, products]);
  const choices = { ...first, ...changed };
  const choose = (id: string, choice: Partial<Choice>) => setChanged((all) => ({ ...all, [id]: { ...choices[id], ...choice, proposed: false } }));

  const wrong = (items ?? []).find((item) => choices[item.id]?.productId && !portionsOf(choices[item.id].portions));
  const problem = !items || !categories ? 'Le menu se charge encore.' : wrong ? `Combien de ventes pour une pièce : ${wrong.name} ?` : null;
  const wanted = normalizeKey(search);
  const categoryOf = categoryResolver(categories ?? []);
  const groups = [...(categories ?? []), { id: '', name: 'Sans catégorie' } as MenuCategory]
    .map((category) => ({ category, own: (items ?? []).filter((i) => (categoryOf(i) ?? '') === category.id && (!wanted || normalizeKey(i.name).includes(wanted))) }))
    .filter(({ own }) => own.length > 0)
    // Drinks and ice creams come before the dishes.
    .sort((a, b) => Number(b.own.some((i) => choices[i.id].productId)) - Number(a.own.some((i) => choices[i.id].productId)));

  const save = async () => {
    const next = Object.fromEntries((items ?? []).flatMap((item) => {
      const { productId, portions } = choices[item.id];
      return productId ? [[item.id, { productId, portions: portionsOf(portions) ?? 1 }] as const] : [];
    }));
    await onSave(next);
    const count = Object.keys(next).length;
    void logAudit(user, role, 'link-stock', { collection: 'inventory', details: { count: `${plural(count, 'article')} du menu` } });
    toast.success('Stock relié au menu', count > 0 ? `${plural(count, 'article')} : le stock baisse à chaque commande.` : 'Aucun article suivi.');
  };

  return (
    <FormDialog
      className="sm:max-w-2xl"
      title="Relier le menu au stock"
      description="Pour chaque article vendu, choisissez le produit qui sort du stock. Laissez « Non suivi » pour les plats cuisinés."
      problem={problem}
      saveLabel="Enregistrer"
      onSave={save}
      onClose={onClose}
    >
      {(tried) => (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" aria-label="Chercher un article du menu" placeholder="Chercher un article du menu" value={search} onChange={(event) => setSearch(event.target.value)} className="pl-10" />
          </div>
          {!items || !categories ? <Skeleton className="h-40" /> : groups.map(({ category, own }) => (
            <section key={category.id} aria-label={category.name} className="overflow-hidden rounded-2xl border border-border/70">
              <h3 className="bg-muted/60 px-4 py-2.5 font-heading text-sm font-bold text-foreground">{category.name}</h3>
              <ul className="divide-y divide-border/70">
                {own.map((item) => {
                  const choice = choices[item.id];
                  const product = products.find(({ id }) => id === choice.productId);
                  return (
                    <li key={item.id} className="grid gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] sm:items-center">
                      <p className="min-w-0 text-sm font-semibold text-foreground">
                        {item.name}
                        {choice.proposed && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-xs font-semibold text-info-ink"><Link2 className="h-3 w-3" aria-hidden="true" />Proposé</span>}
                      </p>
                      <NativeSelect aria-label={`Produit du stock pour ${item.name}`} value={choice.productId} onChange={(event) => {
                        const next = products.find(({ id }) => id === event.target.value);
                        choose(item.id, { productId: event.target.value, portions: next && isShared(next) ? '' : '1' });
                      }}>
                        <option value="">Non suivi</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{productName(p)}</option>)}
                      </NativeSelect>
                      {product && (
                        <label className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:col-start-2">
                          1 {productName(product)} =
                          <input
                            inputMode="numeric"
                            autoComplete="off"
                            aria-label={`Ventes de ${item.name} pour une pièce`}
                            aria-invalid={tried && !portionsOf(choice.portions)}
                            value={choice.portions}
                            onChange={(event) => choose(item.id, { portions: event.target.value })}
                            className="h-9 w-16 rounded-lg border border-input bg-card text-center text-sm font-semibold text-foreground outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-ring/15 aria-[invalid=true]:border-error"
                          />
                          {Number(choice.portions) > 1 ? 'ventes' : 'vente'}
                        </label>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </FormDialog>
  );
}
