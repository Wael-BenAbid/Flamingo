import { useMemo, useState, type ReactNode } from 'react';
import { collection, doc, Timestamp, writeBatch } from 'firebase/firestore';
import { AnimatePresence } from 'motion/react';
import {
  Boxes, CloudOff, CupSoda, IceCream, Link2, Package, PackageCheck, Plus, Search, ShoppingBasket, SprayCan, UtensilsCrossed, Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { confirmAction, notSaved, toast } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { EmptyState, KpiCard, PageHeader, Panel } from '@/components/ui/page';
import { SectionNav } from '@/components/ui/section-nav';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { useStock } from '@/hooks/useStock';
import { isCritical } from '@/lib/alerts';
import { logAudit } from '@/lib/auditLogger';
import { db } from '@/lib/firebase';
import { localDay } from '@/lib/local-day';
import { normalizeKey } from '@/lib/menu';
import { dtText } from '@/lib/money';
import { savePhoto, usePhotos } from '@/lib/photos';
import { categoryOf, moveStock, PRODUCT_CATEGORIES, productName, stockValue, timesPrice, type Product } from '@/lib/stock';
import { plural } from '@/lib/utils';
import { USER_ROLES } from '../../shared/constants';
import { LinksDialog } from './stock/LinksDialog';
import { ProductCard } from './stock/ProductCard';
import { ProductDialog, SaleDialog } from './stock/StockDialogs';

const ALL = 'tout';
const LOW = 'a-racheter';

const ICONS: Record<string, LucideIcon> = {
  Boissons: CupSoda, Nourriture: UtensilsCrossed, Glaces: IceCream, 'Produits nettoyage': SprayCan,
};

const inOrder = (a: Product, b: Product) => productName(a).localeCompare(productName(b), 'fr');
const wholeDt = (value: number) => Math.round(value).toLocaleString('fr-FR');

/** What is left, and what has to be bought. Open to the administrator and the manager; deleting is for the administrator. */
export default function Inventory({ tabs }: { tabs?: ReactNode }) {
  const { update, remove } = useFirestore();
  const { role, user } = useAuth();
  const { stock, links, unreadable, saveLinks } = useStock();
  const products = useMemo(() => (stock ? [...stock].sort(inOrder) : null), [stock]);
  const photoOf = usePhotos();
  const [linking, setLinking] = useState(false);
  const [view, setView] = useState<string>(ALL);
  // A product bought again keeps its place in « À racheter » until the view changes: the next tap must not reach its neighbour.
  const [kept, setKept] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [selling, setSelling] = useState<string | null>(null);

  const groups = useMemo(() => {
    const found = new Map<string, Product[]>(PRODUCT_CATEGORIES.map((name) => [name, []]));
    for (const product of products ?? []) found.set(categoryOf(product), [...(found.get(categoryOf(product)) ?? []), product]);
    return new Map([...found].filter(([, list]) => list.length > 0));
  }, [products]);

  const all = [...groups.values()].flat();
  const low = all.filter(isCritical);
  const nav = [
    { id: ALL, label: 'Tout le stock', hint: plural(all.length, 'produit'), icon: Package },
    { id: LOW, label: 'À racheter', hint: low.length > 0 ? plural(low.length, 'produit') : 'Rien pour le moment', icon: ShoppingBasket },
    ...[...groups].map(([name, list]) => ({ id: name, label: name, hint: plural(list.length, 'produit'), icon: ICONS[name] ?? Boxes })),
  ];
  const current = nav.find(({ id }) => id === view) ?? nav[0];
  const wanted = normalizeKey(search);
  const shown = (current.id === ALL ? all : current.id === LOW ? all.filter((p) => isCritical(p) || kept.includes(p.id)) : groups.get(current.id) ?? [])
    .filter((p) => !wanted || normalizeKey(productName(p)).includes(wanted));
  const sold = products?.find(({ id }) => id === selling);

  const open = (id: string) => {
    setView(id);
    setKept(id === LOW ? low.map((p) => p.id) : []);
  };

  const move = async (product: Product, by: number) => {
    try {
      await update('inventory', product.id, moveStock(product, by));
    } catch {
      notSaved();
    }
  };

  const sell = async (product: Product, quantity: number) => {
    const now = new Date();
    const stamp = Timestamp.fromDate(now);
    const total = timesPrice(product.sellPrice, quantity);
    // The sale and the stock go together, or not at all.
    const batch = writeBatch(db);
    batch.set(doc(collection(db, 'sales')), {
      productId: product.id,
      productName: productName(product),
      quantity,
      unitBuyPrice: product.buyPrice ?? 0,
      unitSellPrice: product.sellPrice ?? 0,
      totalCost: timesPrice(product.buyPrice, quantity),
      totalPrice: total,
      date: localDay(now),
      timestamp: now.getTime(),
      createdAt: stamp,
      updatedAt: stamp,
    });
    batch.update(doc(db, 'inventory', product.id), { ...moveStock(product, -quantity), updatedAt: stamp });
    await batch.commit();
    void logAudit(user, role, 'sale-stock', {
      collection: 'inventory', documentId: product.id, details: { product: productName(product), quantity, total },
    });
    toast.success('Vente enregistrée', `${quantity} × ${productName(product)}, ${dtText(total)}`);
  };

  const drop = async (product: Product) => {
    const name = productName(product);
    const sure = await confirmAction({
      title: `Supprimer « ${name} » ?`,
      description: 'Le produit et sa quantité sont effacés pour toujours. Les ventes déjà faites restent dans le bilan.',
      confirmLabel: 'Supprimer',
      destructive: true,
    });
    if (!sure) return;
    try {
      await remove('inventory', product.id);
      if (photoOf('stock', product.id)) void savePhoto('stock', product.id, null).catch(() => undefined);
      void logAudit(user, role, 'delete-product', { collection: 'inventory', documentId: product.id, details: { name } });
      toast.success('Produit supprimé', name);
    } catch {
      notSaved();
    }
  };

  return (
    <div className="stagger flex flex-col gap-6">
      <PageHeader
        beside
        icon={Package}
        title="Stock"
        description="Ce qu'il reste, et ce qu'il faut racheter."
        actions={(
          <Button size="lg" className="px-5 text-sm max-sm:w-12 max-sm:px-0" aria-label="Ajouter un produit" onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" /><span className="max-sm:hidden">Ajouter un produit</span>
          </Button>
        )}
      />

      {tabs}

      {/* On a phone the products come first. */}
      <div className="grid grid-cols-2 gap-3 max-sm:order-last sm:grid-cols-3 sm:gap-4">
        <KpiCard label="Produits suivis" value={all.length} icon={Package} loading={!products} />
        <KpiCard
          label="À racheter"
          value={low.length}
          icon={low.length > 0 || !products ? ShoppingBasket : PackageCheck}
          tone={low.length > 0 ? 'warning' : 'success'}
          loading={!products}
        />
        <KpiCard className="max-sm:col-span-2" label="Valeur au prix d'achat" value={stockValue(all)} format={wholeDt} unit="DT" icon={Wallet} tone="brand" loading={!products} />
      </div>

      {unreadable ? (
        <Panel><EmptyState icon={CloudOff} title="Le stock n'a pas pu être lu" description="Vérifiez la connexion, puis rechargez la page." /></Panel>
      ) : !products ? (
        <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8" aria-busy="true">
          <div className="flex gap-2 overflow-hidden lg:flex-col">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14 w-40 shrink-0 lg:w-full" />)}</div>
          <div className="grid gap-3 sm:grid-cols-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-44" />)}</div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
          <SectionNav label="Catégories du stock" items={nav} value={current.id} onChange={open} />
          <Panel
            title={current.label}
            description={plural(shown.length, 'produit')}
            actions={all.length > 0 && <Button variant="outline" onClick={() => setLinking(true)}><Link2 aria-hidden="true" />Relier au menu</Button>}
            bodyClassName="space-y-4"
          >
            {all.length > 0 && Object.keys(links).length === 0 && (
              <p className="flex items-start gap-3 rounded-2xl bg-info-soft p-4 text-sm text-info-ink">
                <Link2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Le stock peut baisser tout seul à chaque commande : reliez les boissons et les glaces du menu à leurs produits.</span>
              </p>
            )}
            {all.length > 0 && (
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input type="search" aria-label="Chercher un produit" placeholder="Chercher un produit" value={search} onChange={(event) => setSearch(event.target.value)} className="pl-10" />
              </div>
            )}
            {shown.length === 0 ? (
              wanted ? <EmptyState compact icon={Search} title="Aucun produit trouvé" description="Essayez un autre mot." />
                : current.id === LOW ? <EmptyState compact icon={PackageCheck} title="Rien à racheter" description="Tous les produits sont au-dessus de leur seuil d'alerte." />
                : <EmptyState compact icon={Package} title="Le stock est vide" description="Ajoutez le premier produit, par exemple « Eau minérale »." />
            ) : (
              <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                <AnimatePresence mode="popLayout" initial={false}>
                  {shown.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      photo={photoOf('stock', product.id)}
                      showCategory={!groups.has(current.id)}
                      onMove={(by) => void move(product, by)}
                      onSell={() => setSelling(product.id)}
                      onEdit={() => setEditing(product)}
                      onDelete={role === USER_ROLES.ADMIN ? () => void drop(product) : undefined}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </Panel>
        </div>
      )}

      {editing && (
        <ProductDialog
          product={editing === 'new' ? null : editing}
          products={all}
          startIn={groups.has(current.id) ? current.id : undefined}
          onClose={() => setEditing(null)}
        />
      )}
      {linking && <LinksDialog products={all} links={links} onSave={saveLinks} onClose={() => setLinking(false)} />}
      {sold && <SaleDialog product={sold} onSell={(quantity) => sell(sold, quantity)} onClose={() => setSelling(null)} />}
    </div>
  );
}
