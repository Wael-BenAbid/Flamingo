import { forwardRef, useEffect, useMemo, useState } from 'react';
import { ChefHat, CloudOff, HelpCircle, LayoutGrid, PencilLine, Plus, Search, Trash2, Utensils, Wine } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { confirmAction, notSaved, toast } from '@/components/ui/feedback';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { NumberField } from '@/components/ui/number-field';
import { EmptyState, Panel, Segmented } from '@/components/ui/page';
import { SectionNav } from '@/components/ui/section-nav';
import { PhotoField } from '@/components/ui/photo-field';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { parseAmount } from '@/lib/amount';
import { availability, categoryResolver, isAvailable, normalizeKey, sortCategories, type MenuCategory, type RawMenuItem } from '@/lib/menu';
import { savePhoto, usePhotos } from '@/lib/photos';
import { cn, plural } from '@/lib/utils';
import { USER_ROLES } from '../../../shared/constants';

const ALL = 'tout';
const LOST = 'sans-categorie';

const TARGETS = [
  { value: 'tous', label: 'Les deux' },
  { value: 'cuisinier', label: 'Cuisine' },
  { value: 'barman', label: 'Bar' },
] as const;
type Target = (typeof TARGETS)[number]['value'];

const targetIcon = (category: MenuCategory) =>
  category.target_role === 'barman' ? Wine : category.target_role === 'cuisinier' ? ChefHat : Utensils;
const targetText = (category: MenuCategory) =>
  category.target_role === 'barman' ? 'Bar' : category.target_role === 'cuisinier' ? 'Cuisine' : 'Cuisine et bar';

function CategoryDialog({ category, categories, onClose }: { category: MenuCategory | null; categories: MenuCategory[]; onClose: () => void }) {
  const { create, update } = useFirestore();
  const [name, setName] = useState(category?.name ?? '');
  const [target, setTarget] = useState<Target>(category?.target_role ?? 'tous');
  const [order, setOrder] = useState(String(category?.display_order ?? Math.max(0, ...categories.map((c) => Number(c.display_order) || 0)) + 1));
  const position = parseAmount(order);
  const problem = !name.trim() ? 'Donnez un nom à la catégorie.'
    : categories.some((c) => c.id !== category?.id && normalizeKey(c.name) === normalizeKey(name)) ? 'Cette catégorie existe déjà.'
    : position === null || !Number.isInteger(position) ? "Entrez un nombre entier pour l'ordre."
    : null;

  const save = async () => {
    const data = { name: name.trim(), display_order: position ?? 0, available: true, target_role: target === 'tous' ? null : target };
    if (category) await update<MenuCategory>('menu_categories', category.id, data);
    else await create('menu_categories', data);
    toast.success(category ? 'Catégorie enregistrée' : 'Catégorie ajoutée', data.name);
  };

  return (
    <FormDialog title={category ? 'Modifier la catégorie' : 'Nouvelle catégorie'} problem={problem} saveLabel={category ? 'Enregistrer' : 'Ajouter'} onSave={save} onClose={onClose}>
      {() => (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="category-name">Nom</Label>
            <Input id="category-name" maxLength={100} placeholder="Entrées, Boissons…" value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Qui prépare ?</p>
            <Segmented label="Qui prépare" value={target} onChange={setTarget} options={[...TARGETS]} className="flex w-full" />
          </div>
          <NumberField label="Ordre d'affichage (1 = en premier)" value={order} invalid={problem !== null && position === null} onChange={setOrder} />
        </>
      )}
    </FormDialog>
  );
}

function ItemDialog({ item, items, categories, startIn, categoryOf, onClose }: {
  item: RawMenuItem | null;
  items: RawMenuItem[];
  categories: MenuCategory[];
  startIn: string;
  categoryOf: (item: RawMenuItem) => string | null;
  onClose: () => void;
}) {
  const { create, update } = useFirestore();
  const saved = usePhotos()('menu', item?.id ?? '') ?? null;
  /** undefined: left as it is. */
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  const [name, setName] = useState(item?.name ?? '');
  const [categoryId, setCategoryId] = useState(item ? categoryOf(item) ?? '' : startIn);
  const [price, setPrice] = useState(item ? String(item.price ?? 0) : '');
  const [available, setAvailable] = useState(item ? isAvailable(item) : true);
  const amount = parseAmount(price);
  const problem = !name.trim() ? "Donnez un nom à l'article."
    : !categoryId ? 'Choisissez une catégorie.'
    : amount === null ? 'Entrez un prix.'
    : items.some((i) => i.id !== item?.id && categoryOf(i) === categoryId && normalizeKey(i.name ?? '') === normalizeKey(name)) ? 'Cet article existe déjà dans cette catégorie.'
    : null;

  const save = async () => {
    const data = { name: name.trim(), category_id: categoryId, price: amount ?? 0, ...availability(available, item ?? undefined) };
    let id = item?.id;
    if (id) await update<RawMenuItem>('menu_items', id, data);
    else id = await create('menu_items', data);
    if (id && photo !== undefined) await savePhoto('menu', id, photo).catch(() => toast.warning("La photo n'a pas été enregistrée", "L'article, lui, est bien enregistré. Ouvrez-le pour réessayer."));
    toast.success(item ? 'Article enregistré' : 'Article ajouté', data.name);
  };

  return (
    <FormDialog title={item ? "Modifier l'article" : 'Nouvel article'} problem={problem} saveLabel={item ? 'Enregistrer' : 'Ajouter'} onSave={save} onClose={onClose}>
      {(tried) => (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="item-name">Nom</Label>
            <Input id="item-name" maxLength={150} placeholder="Salade méchouia, Citronnade…" value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <div className="space-y-1.5">
              <Label htmlFor="item-category" className="text-xs text-muted-foreground">Catégorie</Label>
              <NativeSelect id="item-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">Choisir…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </NativeSelect>
            </div>
            <NumberField label="Prix" unit="DT" value={price} invalid={tried && amount === null} onChange={setPrice} />
          </div>
          <PhotoField value={photo === undefined ? saved : photo} onChange={setPhoto} />
          <div className="flex items-center justify-between gap-4 rounded-2xl bg-muted px-4 py-3">
            <Label htmlFor="item-available" className="text-sm font-semibold">Proposé à la commande</Label>
            <Switch id="item-available" checked={available} onCheckedChange={setAvailable} />
          </div>
        </>
      )}
    </FormDialog>
  );
}

interface ItemCardProps {
  item: RawMenuItem;
  photo?: string;
  category?: string;
  canEdit: boolean;
  onToggle: (on: boolean) => void;
  onEdit: () => void;
  onDelete?: () => void;
}

const ItemCard = forwardRef<HTMLLIElement, ItemCardProps>(function ItemCard({ item, photo, category, canEdit, onToggle, onEdit, onDelete }, ref) {
  const on = isAvailable(item);
  return (
    <motion.li
      ref={ref}
      layout="position"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
      className={cn('flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-colors duration-300', on ? 'border-border bg-card' : 'border-dashed border-border bg-muted/60')}
    >
      <div className="flex items-start justify-between gap-3">
        {photo && <img src={photo} alt="" className={cn('h-14 w-14 shrink-0 rounded-xl object-cover', !on && 'opacity-50 grayscale')} />}
        <div className="min-w-0 flex-1">
          <p className={cn('font-heading text-lg font-semibold leading-snug', !on && 'text-muted-foreground')}>{item.name}</p>
          {category && <p className="text-xs text-muted-foreground">{category}</p>}
        </div>
        <p className={cn('shrink-0 font-heading text-xl font-bold leading-snug', !on && 'text-muted-foreground')}>
          {(Number(item.price) || 0).toLocaleString('fr-FR')} <span className="font-sans text-xs font-semibold text-muted-foreground">DT</span>
        </p>
      </div>
      <div className="flex min-h-9 items-center justify-between gap-2">
        <span className="flex items-center gap-2.5">
          {canEdit && <Switch checked={on} onCheckedChange={onToggle} aria-label={`${item.name} proposé à la commande`} />}
          <span className={cn('text-sm font-medium', on ? 'text-success-ink' : 'text-muted-foreground')}>{on ? 'Disponible' : 'Indisponible'}</span>
        </span>
        {canEdit && (
          <span className="-mr-2 flex">
            <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Modifier ${item.name}`} title="Modifier" onClick={onEdit}><PencilLine aria-hidden="true" /></Button>
            {onDelete && (
              <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:bg-error-soft hover:text-error-ink" aria-label={`Supprimer ${item.name}`} title="Supprimer" onClick={onDelete}><Trash2 aria-hidden="true" /></Button>
            )}
          </span>
        )}
      </div>
    </motion.li>
  );
});

/** Categories on one side, their items on the other. Deleting is for administrators (firestore.rules). */
export function MenuEditor() {
  const { role } = useAuth();
  const { subscribe, update, remove } = useFirestore();
  const [categories, setCategories] = useState<MenuCategory[] | null>(null);
  const [items, setItems] = useState<RawMenuItem[] | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [open, setOpen] = useState<string>(ALL);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<MenuCategory | 'new' | null>(null);
  const [item, setItem] = useState<RawMenuItem | 'new' | null>(null);
  const photoOf = usePhotos();
  const canDelete = role === USER_ROLES.ADMIN;
  const canEdit = canDelete || role === USER_ROLES.RESPONSABLE;

  useEffect(() => {
    const failed = () => setUnreadable(true);
    const stops = [
      subscribe<MenuCategory>('menu_categories', (data) => setCategories(data.filter((c) => c.name?.trim()).sort(sortCategories)), [], failed),
      subscribe<RawMenuItem>('menu_items', (data) => setItems(data.filter((i) => i.name?.trim()).sort((a, b) => a.name.localeCompare(b.name, 'fr'))), [], failed),
    ];
    return () => stops.forEach((stop) => stop());
  }, [subscribe]);

  const categoryOf = useMemo(() => categoryResolver(categories ?? []), [categories]);
  const groups = useMemo(() => {
    const found = new Map<string, RawMenuItem[]>();
    for (const i of items ?? []) {
      const id = categoryOf(i) ?? LOST;
      found.set(id, [...(found.get(id) ?? []), i]);
    }
    return found;
  }, [items, categoryOf]);

  if (unreadable) {
    return <Panel><EmptyState icon={CloudOff} title="Le menu n'a pas pu être lu" description="Vérifiez la connexion, puis rechargez la page." /></Panel>;
  }
  if (!categories || !items) {
    return (
      <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8" aria-busy="true">
        <div className="flex gap-2 overflow-hidden lg:flex-col">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14 w-40 shrink-0 lg:w-full" />)}</div>
        <div className="grid gap-3 sm:grid-cols-2">{[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      </div>
    );
  }

  const order = [...categories.map((c) => c.id), LOST];
  const nav = [
    { id: ALL, label: 'Toute la carte', hint: plural(items.length, 'article'), icon: LayoutGrid },
    ...categories.map((c) => ({ id: c.id, label: c.name, hint: `${targetText(c)}, ${plural(groups.get(c.id)?.length ?? 0, 'article')}`, icon: targetIcon(c) })),
    ...(groups.has(LOST) ? [{ id: LOST, label: 'Sans catégorie', hint: plural(groups.get(LOST)?.length ?? 0, 'article'), icon: HelpCircle }] : []),
  ];
  const current = nav.find((n) => n.id === open) ?? nav[0];
  const currentCategory = categories.find((c) => c.id === current.id);
  const wanted = normalizeKey(search);
  const shown = order
    .filter((id) => current.id === ALL || current.id === id)
    .flatMap((id) => groups.get(id) ?? [])
    .filter((i) => !wanted || normalizeKey(i.name).includes(wanted));
  const off = shown.filter((i) => !isAvailable(i)).length;

  const toggle = async (i: RawMenuItem, on: boolean) => {
    try {
      await update<RawMenuItem>('menu_items', i.id, availability(on, i));
    } catch {
      notSaved();
    }
  };

  const drop = async (collection: 'menu_items' | 'menu_categories', id: string, name: string, description: string) => {
    const ok = await confirmAction({ title: `Supprimer « ${name} » ?`, description, confirmLabel: 'Supprimer', destructive: true });
    if (!ok) return;
    try {
      await remove(collection, id);
      if (collection === 'menu_items' && photoOf('menu', id)) void savePhoto('menu', id, null).catch(() => undefined);
      toast.success(collection === 'menu_items' ? 'Article supprimé' : 'Catégorie supprimée', name);
    } catch {
      notSaved();
    }
  };

  const dropCategory = (c: MenuCategory) => {
    if (groups.get(c.id)?.length) toast.warning('Catégorie non vide', 'Supprimez ou déplacez ses articles avant de la supprimer.');
    else void drop('menu_categories', c.id, c.name, 'Cette action est définitive.');
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
      <div className="min-w-0 space-y-3 lg:sticky lg:top-2 lg:self-start">
        <SectionNav label="Catégories du menu" items={nav} value={current.id} onChange={setOpen} />
        {canEdit && (
          <Button variant="outline" className="w-full" onClick={() => setCategory('new')}><Plus aria-hidden="true" />Nouvelle catégorie</Button>
        )}
      </div>

      <Panel
        title={current.label}
        description={`${plural(shown.length, 'article')}${off ? `, dont ${off} indisponible${off > 1 ? 's' : ''}` : ''}`}
        actions={canEdit && (
          <>
            {currentCategory && (
              <Button variant="ghost" size="icon" aria-label={`Modifier la catégorie ${currentCategory.name}`} title="Modifier la catégorie" onClick={() => setCategory(currentCategory)}><PencilLine aria-hidden="true" /></Button>
            )}
            {currentCategory && canDelete && (
              <Button variant="ghost" size="icon" className="hover:bg-error-soft hover:text-error-ink" aria-label={`Supprimer la catégorie ${currentCategory.name}`} title="Supprimer la catégorie" onClick={() => dropCategory(currentCategory)}><Trash2 aria-hidden="true" /></Button>
            )}
            <Button onClick={() => setItem('new')} disabled={categories.length === 0}><Plus aria-hidden="true" />Article</Button>
          </>
        )}
        bodyClassName="space-y-4"
      >
        {items.length > 0 && (
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" aria-label="Chercher un article" placeholder="Chercher un article" value={search} onChange={(event) => setSearch(event.target.value)} className="pl-10" />
          </div>
        )}
        {shown.length === 0 ? (
          <EmptyState
            compact
            icon={Utensils}
            title={wanted ? 'Aucun article trouvé' : categories.length === 0 ? 'La carte est vide' : 'Aucun article ici'}
            description={wanted ? 'Essayez un autre mot.' : categories.length === 0 ? 'Créez une première catégorie, par exemple « Boissons ».' : canEdit ? 'Ajoutez le premier avec le bouton « Article ».' : undefined}
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            <AnimatePresence mode="popLayout" initial={false}>
              {shown.map((i) => (
                <ItemCard
                  key={i.id}
                  item={i}
                  photo={photoOf('menu', i.id)}
                  category={current.id === ALL ? categories.find((c) => c.id === categoryOf(i))?.name ?? 'Sans catégorie' : undefined}
                  canEdit={canEdit}
                  onToggle={(on) => void toggle(i, on)}
                  onEdit={() => setItem(i)}
                  onDelete={canDelete ? () => void drop('menu_items', i.id, i.name, 'Il ne sera plus proposé à la commande.') : undefined}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Panel>

      {category && <CategoryDialog category={category === 'new' ? null : category} categories={categories} onClose={() => setCategory(null)} />}
      {item && (
        <ItemDialog
          item={item === 'new' ? null : item}
          items={items}
          categories={categories}
          startIn={currentCategory?.id ?? categories[0]?.id ?? ''}
          categoryOf={categoryOf}
          onClose={() => setItem(null)}
        />
      )}
    </div>
  );
}
