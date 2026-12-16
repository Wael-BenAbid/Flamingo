import * as React from 'react';
import { useState, useEffect, useMemo } from 'react';
import {
  Package,
  Plus,
  Search,
  AlertTriangle,
  Minus,
  ShoppingCart,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useFirestore } from '../hooks/useFirestore';
import { useAuth } from '../context/AuthContext';
import { USER_ROLES, STOCK_CATEGORY_ACCESS } from '../../shared/constants';
import { logAudit } from '../lib/auditLogger';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, KpiCard, PageHeader } from '@/components/ui/page';
import { confirmAction, toast } from '@/components/ui/feedback';
import { cn } from '@/lib/utils';
import { localDay } from '@/lib/local-day';

interface Product {
  id: string;
  name: string;
  category: 'Boissons' | 'Nourriture' | 'Glaces' | 'Produits nettoyage' | 'Autres';
  stockQuantity: number;
  minStock: number;
  buyPrice: number;
  sellPrice: number;
}

interface SaleRecord {
  productId: string;
  productName: string;
  quantity: number;
  unitBuyPrice: number;
  unitSellPrice: number;
  totalCost: number;
  totalPrice: number;
  date: string;
  timestamp: number;
}

const ALL_CATEGORIES = ['Boissons', 'Nourriture', 'Glaces', 'Produits nettoyage', 'Autres'];

// Mapping catégorie affichée → clé utilisée dans STOCK_CATEGORY_ACCESS
const CATEGORY_TO_KEY: Record<string, string> = {
  'boissons':           'boisson',
  'nourriture':         'nourriture',
  'glaces':             'glace',
  'produits nettoyage': 'produit nettoyage',
  'autres':             'autre',
};

export default function Inventory() {
  const { create, update, subscribe, remove } = useFirestore();
  const { role, user } = useAuth();

  const allowedCategoryKeys = STOCK_CATEGORY_ACCESS[role] ?? [];
  const hasFullAccess = allowedCategoryKeys === 'all';

  // Catégories visibles dans le formulaire d'ajout
  const visibleCategories = hasFullAccess
    ? ALL_CATEGORIES
    : ALL_CATEGORIES.filter((cat) => {
        const key = CATEGORY_TO_KEY[cat.toLowerCase()] ?? cat.toLowerCase();
        return (allowedCategoryKeys as string[]).includes(key);
      });

  // Seuls admin/responsable peuvent créer ou supprimer des produits
  const canManageStock = role === USER_ROLES.ADMIN || role === USER_ROLES.RESPONSABLE;

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSaleOpen, setIsSaleOpen] = useState(false);
  const [saleTarget, setSaleTarget] = useState<Product | null>(null);
  const [saleQuantity, setSaleQuantity] = useState(1);
  const [newProduct, setNewProduct] = useState<Partial<Product>>({
    name: '',
    category: (visibleCategories[0] as Product['category']) ?? 'Boissons',
    stockQuantity: 0,
    minStock: 10,
    buyPrice: 0,
    sellPrice: 0
  });

  useEffect(() => {
    const unsub = subscribe<Product>('inventory', (data) => setProducts(data));
    return () => unsub();
  // subscribe is a stable module-level reference — mount once, clean up on unmount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Produits visibles selon le rôle
  const roleFilteredProducts = useMemo(() => {
    if (hasFullAccess) return products;
    return products.filter((p) => {
      const key = CATEGORY_TO_KEY[p.category.toLowerCase()] ?? p.category.toLowerCase();
      return (allowedCategoryKeys as string[]).includes(key);
    });
  }, [products, hasFullAccess, allowedCategoryKeys]);

  // Filtrage par recherche textuelle
  const filtered = roleFilteredProducts.filter(
    (p) => p.name.toLowerCase().includes(search.toLowerCase())
  );

  const lowStockCount = roleFilteredProducts.filter(
    (p) => p.stockQuantity <= p.minStock
  ).length;

  const stockValue = roleFilteredProducts.reduce(
    (acc, curr) => acc + curr.stockQuantity * curr.buyPrice,
    0
  );

  const handleAdd = async () => {
    if (!newProduct.name || newProduct.stockQuantity === undefined) return;
    if ((newProduct.buyPrice ?? 0) < 0 || (newProduct.sellPrice ?? 0) < 0 || (newProduct.stockQuantity ?? 0) < 0) return;
    await create('inventory', newProduct);
    logAudit(user, role, 'create-product', {
      collection: 'inventory',
      details: { name: newProduct.name, category: newProduct.category },
    });
    setIsAddOpen(false);
    setNewProduct({
      name: '',
      category: (visibleCategories[0] as Product['category']) ?? 'Boissons',
      stockQuantity: 0,
      minStock: 10,
      buyPrice: 0,
      sellPrice: 0
    });
  };

  const updateStock = async (id: string, delta: number) => {
    const p = products.find((prod) => prod.id === id);
    if (!p) return;
    await update('inventory', id, { stockQuantity: Math.max(0, p.stockQuantity + delta) });
  };

  const handleSell = async () => {
    if (!saleTarget || saleQuantity <= 0) return;
    const available = saleTarget.stockQuantity;
    const quantity = Math.min(saleQuantity, available);
    if (quantity <= 0) return;

    const unitBuyPrice = saleTarget.buyPrice || 0;
    const unitSellPrice = saleTarget.sellPrice || 0;
    const now = new Date();

    await create('sales', {
      productId: saleTarget.id,
      productName: saleTarget.name,
      quantity,
      unitBuyPrice,
      unitSellPrice,
      totalCost: unitBuyPrice * quantity,
      totalPrice: unitSellPrice * quantity,
      date: localDay(now),
      timestamp: now.getTime()
    } as SaleRecord);

    await update('inventory', saleTarget.id, {
      stockQuantity: Math.max(0, available - quantity)
    });

    logAudit(user, role, 'sale-stock', {
      collection: 'inventory',
      documentId: saleTarget.id,
      details: { product: saleTarget.name, quantity, total: unitSellPrice * quantity },
    });

    setSaleTarget(null);
    setSaleQuantity(1);
    setIsSaleOpen(false);
  };

  const confirmDelete = async (p: Product) => {
    const ok = await confirmAction({
      title: `Supprimer « ${p.name} » du stock ?`,
      description: 'Le produit et sa quantité seront retirés. Cette action est définitive.',
      confirmLabel: 'Supprimer',
      destructive: true,
    });
    if (!ok) return;
    await remove('inventory', p.id);
    logAudit(user, role, 'delete-product', {
      collection: 'inventory',
      documentId: p.id,
      details: { name: p.name },
    });
    toast.success('Produit supprimé', p.name);
  };

  const openSale = (p: Product) => {
    setSaleTarget(p);
    setSaleQuantity(1);
    setIsSaleOpen(true);
  };

  const stockTone = (p: Product) =>
    p.stockQuantity <= 0 ? 'critical' : p.stockQuantity <= p.minStock ? 'low' : 'ok';

  const qtyClass = {
    critical: 'text-error-ink',
    low: 'text-warning-ink',
    ok: 'text-foreground',
  } as const;

  const stockStepper = (p: Product) => (
    <div className="inline-flex items-center overflow-hidden rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={() => updateStock(p.id, -1)}
        className="grid h-9 w-9 place-items-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label={`Retirer 1 ${p.name}`}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className={cn('min-w-[2.75rem] text-center text-base font-bold tabular-nums', qtyClass[stockTone(p)])}>
        {p.stockQuantity}
      </span>
      <button
        type="button"
        onClick={() => updateStock(p.id, 1)}
        className="grid h-9 w-9 place-items-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label={`Ajouter 1 ${p.name}`}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );

  const rowActions = (p: Product) => (
    <div className="flex items-center justify-end gap-1">
      <Button variant="outline" size="sm" onClick={() => openSale(p)} disabled={p.stockQuantity <= 0}>
        <ShoppingCart aria-hidden />
        Vendre
      </Button>
      {canManageStock && (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => confirmDelete(p)}
          className="text-muted-foreground hover:bg-error-soft hover:text-error-ink"
          aria-label={`Supprimer ${p.name}`}
        >
          <Trash2 />
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Gestion du stock"
        description={
          hasFullAccess
            ? 'Suivez les quantités, ajustez le stock et enregistrez les ventes.'
            : `Vue filtrée : ${visibleCategories.join(', ')}`
        }
        actions={
          canManageStock && (
            <Button onClick={() => setIsAddOpen(true)}>
              <Plus aria-hidden />
              Ajouter un produit
            </Button>
          )
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <KpiCard label="Articles suivis" value={roleFilteredProducts.length} icon={Package} />
        <KpiCard
          label="Stock critique"
          value={lowStockCount}
          unit={lowStockCount === 1 ? 'article' : 'articles'}
          icon={AlertTriangle}
          tone={lowStockCount > 0 ? 'danger' : 'success'}
          hint={lowStockCount > 0 ? 'Au seuil minimum ou en dessous' : 'Tout est au-dessus du seuil'}
        />
        <KpiCard
          label="Valeur du stock"
          value={stockValue.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          unit="DT"
          icon={Wallet}
          hint="Au prix d'achat"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              placeholder="Rechercher un produit…"
              aria-label="Rechercher un produit"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            {filtered.length} produit{filtered.length !== 1 ? 's' : ''}
          </p>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Package}
            title={search ? 'Aucun produit trouvé' : 'Aucun produit en stock'}
            description={search ? 'Essayez un autre nom.' : canManageStock ? 'Ajoutez votre premier produit pour commencer le suivi.' : undefined}
          />
        ) : (
          <>
            {/* Desktop / tablet table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-secondary/70">
                  <tr className="text-xs font-semibold text-muted-foreground">
                    <th scope="col" className="px-5 py-3 font-semibold">Produit</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Catégorie</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Quantité</th>
                    <th scope="col" className="px-4 py-3 font-semibold">État</th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">Prix d'achat</th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">Prix de vente</th>
                    <th scope="col" className="px-5 py-3 text-right font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {filtered.map((p) => (
                    <tr key={p.id} className="transition-colors hover:bg-secondary/40">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-foreground">{p.name}</p>
                        <p className="text-xs text-muted-foreground">Seuil minimum {p.minStock}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{p.category}</td>
                      <td className="px-4 py-3">{stockStepper(p)}</td>
                      <td className="px-4 py-3"><StatusBadge status={stockTone(p)} size="sm" /></td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{p.buyPrice.toFixed(2)} DT</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{p.sellPrice.toFixed(2)} DT</td>
                      <td className="px-5 py-3">{rowActions(p)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phone cards */}
            <ul className="divide-y divide-border/70 md:hidden">
              {filtered.map((p) => (
                <li key={p.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{p.name}</p>
                      <p className="text-sm text-muted-foreground">{p.category} · seuil {p.minStock}</p>
                    </div>
                    <StatusBadge status={stockTone(p)} size="sm" />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    {stockStepper(p)}
                    <p className="text-sm tabular-nums text-muted-foreground">
                      Vente <span className="font-semibold text-foreground">{p.sellPrice.toFixed(2)} DT</span>
                    </p>
                  </div>
                  {rowActions(p)}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* Add product */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nouveau produit</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 py-2 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="np-name">Nom du produit</Label>
              <Input
                id="np-name"
                value={newProduct.name}
                onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Catégorie</Label>
              <Select
                value={newProduct.category}
                onValueChange={(val: any) => setNewProduct({ ...newProduct, category: val })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {visibleCategories.map((cat) => (
                    <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-min">Seuil d'alerte</Label>
              <Input
                id="np-min"
                type="number"
                inputMode="numeric"
                value={newProduct.minStock}
                onChange={(e) => setNewProduct({ ...newProduct, minStock: parseInt(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-qty">Quantité initiale</Label>
              <Input
                id="np-qty"
                type="number"
                inputMode="numeric"
                value={newProduct.stockQuantity}
                onChange={(e) => setNewProduct({ ...newProduct, stockQuantity: parseInt(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-buy">Prix d'achat (DT)</Label>
              <Input
                id="np-buy"
                type="number"
                inputMode="decimal"
                value={newProduct.buyPrice}
                onChange={(e) => setNewProduct({ ...newProduct, buyPrice: parseFloat(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="np-sell">Prix de vente (DT)</Label>
              <Input
                id="np-sell"
                type="number"
                inputMode="decimal"
                value={newProduct.sellPrice}
                onChange={(e) => setNewProduct({ ...newProduct, sellPrice: parseFloat(e.target.value) })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddOpen(false)}>Annuler</Button>
            <Button onClick={handleAdd}>Ajouter le produit</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sale */}
      <Dialog open={isSaleOpen} onOpenChange={setIsSaleOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Vendre {saleTarget?.name ?? 'un produit'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="sale-qty">Quantité</Label>
              <Input
                id="sale-qty"
                type="number"
                inputMode="numeric"
                min={1}
                max={saleTarget?.stockQuantity ?? 1}
                value={saleQuantity}
                onChange={(e) => setSaleQuantity(Math.max(1, parseInt(e.target.value) || 1))}
              />
              <p className="text-xs text-muted-foreground">{saleTarget?.stockQuantity ?? 0} en stock</p>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-secondary/60 p-3">
                <dt className="text-muted-foreground">Prix d'achat</dt>
                <dd className="mt-0.5 font-semibold tabular-nums">{(saleTarget?.buyPrice ?? 0).toFixed(2)} DT</dd>
              </div>
              <div className="rounded-lg bg-secondary/60 p-3">
                <dt className="text-muted-foreground">Total vente</dt>
                <dd className="mt-0.5 font-semibold tabular-nums">{((saleTarget?.sellPrice ?? 0) * saleQuantity).toFixed(2)} DT</dd>
              </div>
            </dl>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsSaleOpen(false)}>Annuler</Button>
            <Button onClick={handleSell}>
              <ShoppingCart aria-hidden />
              Valider la vente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
