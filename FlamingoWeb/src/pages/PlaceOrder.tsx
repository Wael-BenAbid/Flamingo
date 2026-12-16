import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, getDoc, getDocs, query, Timestamp, updateDoc, where, type FirestoreError } from 'firebase/firestore';
import { ChevronDown, ChevronRight, ConciergeBell, Loader2, Search, SendHorizonal, ShoppingCart, UtensilsCrossed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PriceText } from '@/components/ui/price-text';
import { EmptyState, Segmented } from '@/components/ui/page';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { MenuItemCard, PalmLeaf, TableTile } from '@/components/orders/OrderPieces';
import { FloorPlan } from '@/components/orders/FloorPlan';
import { TABLE_STATUS } from '@/components/orders/table-status';
import { resolveLayout } from '@/lib/floor-plan';
import { cn } from '@/lib/utils';
import { localDay } from '@/lib/local-day';
import { useAuth } from '../context/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { db } from '../lib/firebase';
import { toast } from '@/components/ui/feedback';

interface PositionCategory {
  id: string;
  type: string;
  count: number;
  price?: number;
  display_order?: number;
  available?: boolean;
  /** Saved floor plan, see lib/floor-plan. */
  layout?: unknown;
}

interface ConfirmedReservation {
  id: string;
  adults: number;
  children: number;
  positionType: string;
  positionNumber?: string;
  status: string;
  date: string;
}

interface TableOrder {
  id: string;
  table_number: string;
  status: string;
  items: any[];
  total_price: number;
  created_at: any;
  updated_at: any;
}

interface MenuCategory {
  id: string;
  name: string;
  display_order?: number;
  available?: boolean;
}

interface RawMenuItem {
  id: string;
  name: string;
  category_id?: string;
  categoryId?: string;
  category?: string;
  price: number;
  is_available?: boolean;
  isAvailable?: boolean;
  available?: boolean;
}

interface MenuItem {
  id: string;
  name: string;
  categoryId: string | null;
  sourceCategoryLabel: string;
  price: number;
  isAvailable: boolean;
}

interface TableOrderItem {
  item_id: string;
  name: string;
  quantity: number;
  notes: string;
  unit_price: number;
}

interface AppConfigDoc {
  total_tables_count?: number;
}

/** Items shown per category while every category is displayed. */
const MENU_PREVIEW = 4;

const normalizeNumber = (value: unknown) => Math.max(0, Number(value) || 0);

const normalizeKey = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const sortPositions = (left: PositionCategory, right: PositionCategory) => {
  const leftOrder = normalizeNumber(left.display_order);
  const rightOrder = normalizeNumber(right.display_order);

  if (leftOrder !== rightOrder) {
    return leftOrder - rightOrder;
  }

  return left.type.localeCompare(right.type, 'fr');
};

const sortCategories = (left: MenuCategory, right: MenuCategory) => {
  const leftOrder = normalizeNumber(left.display_order);
  const rightOrder = normalizeNumber(right.display_order);

  if (leftOrder !== rightOrder) {
    return leftOrder - rightOrder;
  }

  return left.name.localeCompare(right.name, 'fr');
};

export default function PlaceOrder() {
  const { subscribe } = useFirestore();
  const { user } = useAuth();
  const [positions, setPositions] = useState<PositionCategory[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<RawMenuItem[]>([]);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fallbackTablesCount, setFallbackTablesCount] = useState(0);
  const [streamErrors, setStreamErrors] = useState<Record<string, string>>({});
  const [tableOrders, setTableOrders] = useState<TableOrder[]>([]);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [confirmedReservations, setConfirmedReservations] = useState<ConfirmedReservation[]>([]);
  const [exceedWarning, setExceedWarning] = useState<string | null>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [tableView, setTableView] = useState<'list' | 'plan'>('list');
  const [activeCategory, setActiveCategory] = useState('all');
  const [collapsedZones, setCollapsedZones] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const setCollectionError = (collectionName: string, error: FirestoreError) => {
      setStreamErrors((current) => ({ ...current, [collectionName]: error.message }));
    };

    const loadMenuFallback = async () => {
      try {
        const [categoriesSnap, itemsSnap] = await Promise.all([
          getDocs(query(collection(db, 'menu_categories'))),
          getDocs(query(collection(db, 'menu_items'))),
        ]);

        if (categoriesSnap.size > 0) {
          setCategories(
            categoriesSnap.docs.map((snapshotDoc) => ({
              ...(snapshotDoc.data() as MenuCategory),
              id: snapshotDoc.id,
            }))
          );
        }

        if (itemsSnap.size > 0) {
          setItems(
            itemsSnap.docs.map((snapshotDoc) => ({
              ...(snapshotDoc.data() as RawMenuItem),
              id: snapshotDoc.id,
            }))
          );
        }
      } catch (error) {
        if (error instanceof Error) {
          setStreamErrors((current) => ({
            ...current,
            menu_fallback: error.message,
          }));
        }
      }
    };

const unsubPositions = subscribe<PositionCategory>('positions', (data) => {
       setPositions((data || []).filter((position) => position?.type?.trim()));
       setStreamErrors((current) => {
         if (!current.positions) return current;
         const { positions: _, ...rest } = current;
         return rest;
       });
     }, [], (error) => setCollectionError('positions', error));

     const startOfToday = new Date();
     startOfToday.setHours(0, 0, 0, 0);
     const unsubTableOrders = subscribe<TableOrder>('table_orders', (data) => {
       // Only active orders from today
       const activeOrders = (data || []).filter(
         (order) => order.status && !['completed', 'delivered', 'cancelled', 'paid'].includes(order.status)
       );
       setTableOrders(activeOrders);
       setStreamErrors((current) => {
         if (!current.table_orders) return current;
         const { table_orders: _, ...rest } = current;
         return rest;
       });
     }, [where('created_at', '>=', Timestamp.fromDate(startOfToday))], (error) => setCollectionError('table_orders', error));

    const unsubCategories = subscribe<MenuCategory>('menu_categories', (data) => {
      setCategories((data || []).filter((category) => category?.name?.trim()));
      setStreamErrors((current) => {
        if (!current.menu_categories) return current;
        const { menu_categories: _, ...rest } = current;
        return rest;
      });
    }, [], (error) => setCollectionError('menu_categories', error));

    const unsubItems = subscribe<RawMenuItem>('menu_items', (data) => {
      setItems((data || []).filter(Boolean));
      setStreamErrors((current) => {
        if (!current.menu_items) return current;
        const { menu_items: _, ...rest } = current;
        return rest;
      });
    }, [], (error) => setCollectionError('menu_items', error));

    void loadMenuFallback();

    const todayStr = localDay();
    const unsubReservations = subscribe<ConfirmedReservation>(
      'reservations',
      (data) => {
        setConfirmedReservations(
          (data || []).filter(
            (r) =>
              r.status === 'confirmed' &&
              r.positionType?.trim() &&
              r.positionNumber?.trim(),
          ),
        );
      },
      [where('date', '==', todayStr)],
    );

    return () => {
      unsubPositions();
      unsubTableOrders();
      unsubCategories();
      unsubItems();
      unsubReservations();
    };
  // subscribe is a stable module-level reference — intentionally omitted from deps
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let mounted = true;

    const loadAppConfig = async () => {
      try {
        const snapshot = await getDoc(doc(db, 'settings', 'app_config'));
        const data = snapshot.data() as AppConfigDoc | undefined;
        if (mounted) {
          setFallbackTablesCount(Math.max(0, Number(data?.total_tables_count) || 0));
        }
      } catch {
        if (mounted) {
          setFallbackTablesCount(0);
        }
      }
    };

    loadAppConfig();

    return () => {
      mounted = false;
    };
  }, []);

  const visiblePositions = useMemo(() => {
    return [...positions]
      .filter((position) => position.available !== false)
      .map((position) => ({
        ...position,
        count: normalizeNumber(position.count),
        price: Number(position.price) || 0,
      }))
      .sort(sortPositions);
  }, [positions]);

  const visibleCategories = useMemo(() => {
    return [...categories]
      .filter((category) => category.available !== false)
      .sort(sortCategories);
  }, [categories]);

  const visibleItems = useMemo(() => {
    const categoryIds = new Set(visibleCategories.map((category) => category.id));
    const categoryByName = new Map(visibleCategories.map((category) => [category.name.trim().toLowerCase(), category.id]));
    const categoryByNormalizedName = new Map(visibleCategories.map((category) => [normalizeKey(category.name), category.id]));
    const categoryByNormalizedId = new Map(visibleCategories.map((category) => [normalizeKey(category.id), category.id]));

    const resolveCategoryId = (rawItem: RawMenuItem) => {
      const candidates = [rawItem.category_id, rawItem.categoryId, rawItem.category]
        .map((value) => value?.trim())
        .filter((value): value is string => Boolean(value));

      for (const candidate of candidates) {
        if (categoryIds.has(candidate)) {
          return candidate;
        }
      }

      for (const candidate of candidates) {
        const byName = categoryByName.get(candidate.toLowerCase());
        if (byName) {
          return byName;
        }
      }

      for (const candidate of candidates) {
        const normalizedCandidate = normalizeKey(candidate);
        const byNormalizedName = categoryByNormalizedName.get(normalizedCandidate);
        if (byNormalizedName) {
          return byNormalizedName;
        }
        const byNormalizedId = categoryByNormalizedId.get(normalizedCandidate);
        if (byNormalizedId) {
          return byNormalizedId;
        }
      }

      return '';
    };

    return [...items]
      .map((item) => {
        const name = item.name?.trim();
        const resolvedCategoryId = resolveCategoryId(item);
        const sourceCategoryLabel = item.category?.trim() || item.category_id?.trim() || item.categoryId?.trim() || '';
        const isAvailable = item.available !== false && item.is_available !== false && item.isAvailable !== false;

        if (!name) {
          return null;
        }

        return {
          id: item.id,
          name,
          categoryId: resolvedCategoryId || null,
          sourceCategoryLabel,
          price: Number(item.price) || 0,
          isAvailable,
        } satisfies MenuItem;
      })
        .filter((item): item is MenuItem => Boolean(item))
      .sort((left, right) => left.name.localeCompare(right.name, 'fr'));
  }, [items, visibleCategories]);

  const itemLookup = useMemo(() => {
    return new Map(visibleItems.map((item) => [item.id, item]));
  }, [visibleItems]);

  const itemsByCategory = useMemo(() => {
    const grouped = new Map<string, MenuItem[]>();
    const uncategorizedKey = '__uncategorized__';

    visibleCategories.forEach((category) => {
      grouped.set(category.id, []);
    });

    grouped.set(uncategorizedKey, []);

    visibleItems.forEach((item) => {
      const groupKey = item.categoryId || uncategorizedKey;
      const currentItems = grouped.get(groupKey) || [];
      currentItems.push(item);
      grouped.set(groupKey, currentItems);
    });

    return grouped;
  }, [visibleCategories, visibleItems]);

  const reservationByTable = useMemo(() => {
    const map = new Map<string, ConfirmedReservation>();
    confirmedReservations.forEach((r) => {
      if (r.positionType?.trim() && r.positionNumber?.trim()) {
        map.set(`${r.positionType.trim()} ${r.positionNumber!.trim()}`, r);
      }
    });
    return map;
  }, [confirmedReservations]);

  const availableTableLabels = useMemo(() => {
    const labels = new Set<string>();

    visiblePositions.forEach((position) => {
      const baseLabel = position.type.trim();
      for (let index = 0; index < position.count; index += 1) {
        labels.add(`${baseLabel} ${index + 1}`);
      }
    });

    if (labels.size === 0 && fallbackTablesCount > 0) {
      for (let index = 0; index < fallbackTablesCount; index += 1) {
        labels.add(`Table ${index + 1}`);
      }
    }

    return labels;
  }, [fallbackTablesCount, visiblePositions]);

  const fallbackTableLabels = useMemo(
    () => (visiblePositions.length === 0 ? Array.from(availableTableLabels) : []),
    [availableTableLabels, visiblePositions.length]
  );

const getTableStatus = (tableLabel: string): "free" | "occupied" | "to-pay" | "reserved" | "cleaning" => {
  const activeOrder = tableOrders.find((order) => order.table_number === tableLabel);
  const hasReservation = reservationByTable.has(tableLabel);
  if (activeOrder) return 'occupied';
  if (hasReservation) return 'reserved';
  return 'free';
};

  const totalArticles = useMemo(() => {
    return Object.values(cart).reduce((sum, quantity) => sum + normalizeNumber(quantity), 0);
  }, [cart]);

  const cartLines = useMemo<TableOrderItem[]>(() => {
    return Object.entries(cart)
      .map(([itemId, quantity]) => {
        const menuItem = itemLookup.get(itemId);
        const safeQuantity = normalizeNumber(quantity);

        if (!menuItem || safeQuantity <= 0) {
          return null;
        }

        return {
          item_id: itemId,
          name: menuItem.name.trim(),
          quantity: safeQuantity,
          notes: '',
          unit_price: Number(menuItem.price) || 0,
        };
      })
      .filter(Boolean) as TableOrderItem[];
  }, [cart, itemLookup]);

  const totalPrice = useMemo(() => {
    return cartLines.reduce((sum, line) => sum + line.unit_price * line.quantity, 0);
  }, [cartLines]);

  useEffect(() => {
    if (selectedTable && !availableTableLabels.has(selectedTable)) {
      setSelectedTable(null);
    }
  }, [availableTableLabels, selectedTable]);

  const handleTableSelect = (tableLabel: string) => {
    const existingOrder = tableOrders.find((order) => order.table_number === tableLabel);
    setSelectedTable(tableLabel);
    if (existingOrder) {
      setActiveOrderId(existingOrder.id);
      const preloadedCart: Record<string, number> = {};
      (existingOrder.items as TableOrderItem[]).forEach((item) => {
        if (item.item_id && item.quantity > 0) {
          preloadedCart[item.item_id] = item.quantity;
        }
      });
      setCart(preloadedCart);
    } else {
      setActiveOrderId(null);
      setCart({});
    }
  };

  // Catégorie "Plats principaux" : limite = nb de personnes de la réservation
  const platsPrincipauxCatId = useMemo(() => {
    const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return visibleCategories.find((c) =>
      normalize(c.name).includes('plat') || normalize(c.name).includes('principal')
    )?.id ?? null;
  }, [visibleCategories]);

  const updateQuantity = (itemId: string, delta: number) => {
    if (delta > 0 && platsPrincipauxCatId) {
      const item = itemLookup.get(itemId);
      if (item?.categoryId === platsPrincipauxCatId) {
        const reservation = selectedTable ? reservationByTable.get(selectedTable) : null;
        const maxPersons = reservation ? reservation.adults + reservation.children : null;
        if (maxPersons !== null) {
          const currentCatTotal = Object.entries(cart).reduce((sum, [id, qty]) => {
            const cartItem = itemLookup.get(id);
            return cartItem?.categoryId === platsPrincipauxCatId ? sum + normalizeNumber(qty) : sum;
          }, 0);
          if (currentCatTotal + delta > maxPersons) {
            setExceedWarning(
              `Maximum atteint : ${maxPersons} plat${maxPersons > 1 ? 's' : ''} principal${maxPersons > 1 ? 'x' : ''} pour ${maxPersons} personne${maxPersons > 1 ? 's' : ''}`
            );
            return;
          }
        }
      }
    }
    setCart((current) => {
      const next = { ...current };
      const currentQuantity = normalizeNumber(next[itemId]);
      const newQuantity = currentQuantity + delta;
      if (newQuantity <= 0) { delete next[itemId]; return next; }
      next[itemId] = newQuantity;
      return next;
    });
  };

  const handleSendOrder = async () => {
    if (!selectedTable) {
      toast.warning('Choisissez une table', "Sélectionnez la table avant d'envoyer la commande.");
      return;
    }

    if (cartLines.length === 0) {
      toast.warning('Panier vide', 'Ajoutez au moins un article.');
      return;
    }

    const tableLabel = selectedTable;
    const now = Timestamp.now();
    const serverName = user?.displayName?.trim() || user?.email?.trim() || 'Staff';

    setIsSubmitting(true);

    try {
      if (activeOrderId) {
        await updateDoc(doc(db, 'table_orders', activeOrderId), {
          items: cartLines,
          total_price: totalPrice,
          updated_at: now,
          server_id: user?.uid || '',
          server_name: serverName,
        });
        setCart({});
        setActiveOrderId(null);
        setSelectedTable(null);
        toast.success('Commande mise à jour', tableLabel);
      } else {
        await addDoc(collection(db, 'table_orders'), {
          table_number: tableLabel,
          server_id: user?.uid || '',
          server_name: serverName,
          status: 'pending',
          items: cartLines,
          total_price: totalPrice,
          created_at: now,
          updated_at: now,
        });
        setCart({});
        setSelectedTable(null);
        toast.success('Commande envoyée en cuisine', tableLabel);
      }
    } catch (error) {
      console.error("Erreur lors de l'envoi de la commande", error);
      toast.error("La commande n'a pas été envoyée", 'Vérifiez la connexion puis réessayez.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const uncategorizedItems = itemsByCategory.get('__uncategorized__') || [];
  const hasMenuItems = visibleItems.length > 0;
  const streamErrorEntries = Object.entries(streamErrors);
  const hasMenuStreamError = streamErrorEntries.some(([name]) => name === 'menu_categories' || name === 'menu_items');

  // ── Presentation only: table groups and menu sections ───────────────
  const tableGroups = (
    visiblePositions.length > 0
      ? visiblePositions.map((position) => {
          const zone = position.type.trim();
          return {
            id: position.id,
            name: zone,
            layout: resolveLayout(normalizeNumber(position.count), position.layout),
            tables: Array.from({ length: normalizeNumber(position.count) }, (_, i) => ({
              label: `${zone} ${i + 1}`,
              number: String(i + 1),
            })),
          };
        })
      : fallbackTableLabels.length > 0
        ? [{
            id: 'fallback',
            name: 'Tables',
            layout: null,
            tables: fallbackTableLabels.map((label) => ({ label, number: label.replace('Table ', '') })),
          }]
        : []
  );
  const tableQuery = normalizeKey(tableSearch);
  const shownGroups = tableGroups
    .map((group) => ({
      ...group,
      shown: tableQuery ? group.tables.filter((t) => normalizeKey(t.label).includes(tableQuery)) : group.tables,
    }))
    .filter((group) => !tableQuery || group.shown.length > 0);

  const menuSections = [
    ...visibleCategories.map((c) => ({ id: c.id, name: c.name, items: itemsByCategory.get(c.id) || [] })),
    { id: '__uncategorized__', name: 'Non classés', items: uncategorizedItems },
  ].filter((section) => section.items.length > 0);
  const activeSection = menuSections.some((section) => section.id === activeCategory) ? activeCategory : 'all';
  const shownSections = activeSection === 'all' ? menuSections : menuSections.filter((section) => section.id === activeSection);

  const toggleZone = (id: string) =>
    setCollapsedZones((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const sendLabel = isSubmitting ? 'Envoi en cours…' : activeOrderId ? 'Mettre à jour la commande' : 'Envoyer en cuisine';

  return (
    <div className="text-navy">
      <header className="relative flex items-center gap-4 overflow-hidden pb-6 sm:gap-5">
        <PalmLeaf className="pointer-events-none absolute -top-8 right-4 hidden h-40 text-success/15 xl:block" />
        <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-coral-strong text-white sm:h-16 sm:w-16" aria-hidden="true">
          <ConciergeBell className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={1.75} />
        </span>
        <div className="relative min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-[28px] sm:leading-9">Prendre une commande</h1>
          <p className="mt-0.5 text-sm text-muted-foreground sm:text-base">
            Choisissez une table, ajoutez les articles, puis envoyez en cuisine.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-5">
        {/* ── Tables ── */}
        <section aria-labelledby="tables-title" className="rounded-2xl border border-border bg-card p-4 sm:p-5 lg:col-span-5 xl:col-span-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="tables-title" className="text-lg font-bold">Tables</h2>
              <p className="text-sm text-muted-foreground">Choisissez la table à servir</p>
            </div>
            {visiblePositions.length > 0 && (
              <Segmented
                label="Affichage des tables"
                value={tableView}
                onChange={setTableView}
                options={[{ value: 'list', label: 'Liste' }, { value: 'plan', label: 'Plan' }]}
              />
            )}
          </div>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={tableSearch}
              onChange={(event) => setTableSearch(event.target.value)}
              placeholder="Rechercher une table…"
              aria-label="Rechercher une table"
              className="h-11 pl-10"
            />
          </div>

          {tableView === 'plan' && (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground" aria-label="Légende du plan">
              {(['free', 'reserved', 'occupied'] as const).map((status) => (
                <li key={status} className="flex items-center gap-1.5">
                  <span className={cn('h-3.5 w-3.5 rounded border', TABLE_STATUS[status].tile)} aria-hidden="true" />
                  {TABLE_STATUS[status].label}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-2 divide-y divide-border/70">
            {shownGroups.map((group) => {
              const open = !!tableQuery || !collapsedZones.has(group.id);
              return (
                <div key={group.id} className="py-2">
                  <button
                    type="button"
                    onClick={() => toggleZone(group.id)}
                    aria-expanded={open}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform duration-200', !open && '-rotate-90')} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{group.name}</span>
                    <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                      {group.tables.length} table{group.tables.length > 1 ? 's' : ''}
                    </span>
                  </button>
                  {open && (
                    group.shown.length > 0 && tableView === 'plan' && group.layout ? (
                      <div className="pb-2 pt-1">
                        <FloorPlan
                          area={group.name}
                          layout={Object.fromEntries(Object.entries(group.layout).filter(([n]) => group.shown.some((t) => t.number === n)))}
                          selected={selectedTable}
                          statusOf={getTableStatus}
                          onSelect={handleTableSelect}
                        />
                      </div>
                    ) : group.shown.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2 pb-2 pt-1 sm:grid-cols-5 lg:grid-cols-3">
                        {group.shown.map((table) => (
                          <TableTile
                            key={table.label}
                            number={table.number}
                            label={table.label}
                            status={getTableStatus(table.label)}
                            selected={selectedTable === table.label}
                            guests={reservationByTable.get(table.label)}
                            onSelect={() => handleTableSelect(table.label)}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="pb-2 text-sm text-muted-foreground">Aucune table configurée pour cette zone.</p>
                    )
                  )}
                </div>
              );
            })}
          </div>

          {shownGroups.length === 0 && (
            <EmptyState
              compact
              icon={tableQuery ? Search : UtensilsCrossed}
              title={tableQuery ? 'Aucune table trouvée' : 'Aucune table configurée'}
              description={tableQuery ? 'Essayez un autre nom ou numéro.' : 'Ajoutez-les depuis la page Menus & tables.'}
            />
          )}
        </section>

        {/* ── Menu ── */}
        <section aria-labelledby="menu-title" className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5 lg:col-span-7 xl:col-span-8">
          <h2 id="menu-title" className="text-lg font-bold">Menu</h2>
          <p className="text-sm text-muted-foreground">Ajoutez les articles à la commande</p>

          {hasMenuStreamError && (
            <div role="alert" className="mt-4 rounded-lg bg-error-soft p-4 text-sm text-error-ink">
              <p className="font-semibold">Le menu n'a pas pu être chargé.</p>
              <p className="mt-0.5">Vérifiez la connexion. Si le problème continue, un administrateur doit vérifier l'accès de ce compte au menu.</p>
            </div>
          )}

          {menuSections.length > 1 && (
            <div role="group" aria-label="Catégories du menu" className="mt-4 flex gap-1 overflow-x-auto rounded-full bg-secondary p-1 [scrollbar-width:none]">
              {[{ id: 'all', name: 'Tout' }, ...menuSections].map((section) => {
                const active = activeSection === section.id;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setActiveCategory(section.id)}
                    aria-current={active ? 'true' : undefined}
                    className={cn(
                      'h-11 shrink-0 whitespace-nowrap rounded-full px-5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      active ? 'bg-coral-strong text-white' : 'text-navy hover:bg-card',
                    )}
                  >
                    {section.name}
                  </button>
                );
              })}
            </div>
          )}

          {hasMenuItems ? (
            <div className="mt-5 space-y-7">
              {shownSections.map((section) => {
                const preview = activeSection === 'all' && menuSections.length > 1;
                // Items already in the cart stay visible even in the short preview.
                const items = preview
                  ? section.items.filter((item, index) => index < MENU_PREVIEW || normalizeNumber(cart[item.id]) > 0)
                  : section.items;
                return (
                  <div key={section.id}>
                    <div className="mb-3 flex min-h-[44px] items-center justify-between gap-3">
                      <h3 className="border-l-[3px] border-coral-strong pl-2.5 text-base font-bold">{section.name}</h3>
                      {preview && items.length < section.items.length && (
                        <button
                          type="button"
                          onClick={() => setActiveCategory(section.id)}
                          className="flex min-h-[44px] items-center gap-1 rounded-md px-2 text-sm font-semibold text-coral-ink hover:underline"
                        >
                          Voir tout ({section.items.length})
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                      {items.map((item) => (
                        <MenuItemCard
                          key={item.id}
                          name={item.name}
                          price={Number(item.price || 0)}
                          category={section.id === '__uncategorized__' ? item.sourceCategoryLabel : section.name}
                          note={section.id === '__uncategorized__' && item.sourceCategoryLabel ? `Catégorie d'origine : ${item.sourceCategoryLabel}` : undefined}
                          available={item.isAvailable}
                          quantity={normalizeNumber(cart[item.id])}
                          onChange={(delta) => updateQuantity(item.id, delta)}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            !hasMenuStreamError && (
              <EmptyState
                icon={UtensilsCrossed}
                title="Aucun article au menu"
                description="Un administrateur ou un responsable peut en ajouter depuis Menus & tables."
              />
            )
          )}
        </section>
      </div>

      {/* ── Plats principaux: one per guest ── */}
      <AlertDialog open={!!exceedWarning} onOpenChange={(open) => { if (!open) setExceedWarning(null); }}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Nombre de plats dépassé</AlertDialogTitle>
            <AlertDialogDescription>{exceedWarning}</AlertDialogDescription>
          </AlertDialogHeader>
          <Button onClick={() => setExceedWarning(null)}>J'ai compris</Button>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Order bar, always within thumb reach ── */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-5 bg-background sm:-mx-6 lg:mx-0 lg:pb-4">
        <div
          role="region"
          aria-label="Commande en cours"
          className="flex items-center gap-3 border-t border-border bg-card px-4 py-3 sm:px-6 lg:rounded-2xl lg:border lg:px-4 lg:shadow-level-3"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-coral-soft text-coral-ink" aria-hidden="true">
            <ShoppingCart className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-muted-foreground">
              {selectedTable ? `${selectedTable}${activeOrderId ? ', commande existante' : ''}` : 'Aucune table choisie'}
            </p>
            <p className="flex items-baseline gap-2 whitespace-nowrap font-bold tabular-nums">
              {totalArticles} article{totalArticles > 1 ? 's' : ''}
              <PriceText amount={totalPrice} size="medium" />
            </p>
          </div>
          <button
            type="button"
            onClick={handleSendOrder}
            disabled={!selectedTable || cartLines.length === 0 || isSubmitting}
            aria-label={selectedTable ? `${sendLabel}, ${selectedTable}` : sendLabel}
            className="flex h-12 min-w-[48px] shrink-0 items-center justify-center gap-2.5 rounded-full bg-coral-strong px-3.5 text-base font-semibold text-white outline-none transition-colors hover:bg-coral-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground sm:rounded-xl sm:px-8"
          >
            {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <SendHorizonal className="h-5 w-5" aria-hidden="true" />}
            <span className="max-sm:hidden">{sendLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
