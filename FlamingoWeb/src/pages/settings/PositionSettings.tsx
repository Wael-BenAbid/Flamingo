import { useEffect, useState, type FormEvent } from 'react';
import { CloudOff, Loader2, MapPin, Plus, Save, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { confirmAction, notSaved, toast } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { EmptyState, Panel } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { parseAmount } from '@/lib/amount';
import { cn } from '@/lib/utils';
import { USER_ROLES } from '../../../shared/constants';

interface Position {
  id: string;
  type: string;
  count: number;
  price: number;
  childPrice?: number;
  display_order?: number;
}

type Field = 'count' | 'price' | 'childPrice';
type Fields = Record<Field, string>;

const FIELDS: { field: Field; label: string; unit?: string }[] = [
  { field: 'count', label: 'Places' },
  { field: 'price', label: 'Adulte', unit: 'DT' },
  { field: 'childPrice', label: 'Enfant', unit: 'DT' },
];

const toText = (p: Position): Fields => ({
  count: String(p.count ?? 0),
  price: String(p.price ?? 0),
  childPrice: String(p.childPrice ?? Math.round((p.price ?? 0) * 0.5)),
});

/** Places are whole numbers. */
function toNumber(field: Field, text: string): number | null {
  const value = parseAmount(text);
  return field === 'count' && value !== null && !Number.isInteger(value) ? null : value;
}

const toNumbers = (fields: Fields) => {
  const count = toNumber('count', fields.count);
  const price = toNumber('price', fields.price);
  const childPrice = toNumber('childPrice', fields.childPrice);
  return count === null || price === null || childPrice === null ? null : { count, price, childPrice };
};

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function AddPosition({ open, onClose, positions }: { open: boolean; onClose: () => void; positions: Position[] }) {
  const { create } = useFirestore();
  const empty = { type: '', count: '', price: '', childPrice: '' };
  const [form, setForm] = useState(empty);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const numbers = toNumbers(form);
  const type = form.type.trim();
  const problem = !type ? 'Donnez un nom à cet espace.'
    : positions.some((p) => sameName(p.type, type)) ? 'Cet espace existe déjà.'
    : !numbers ? 'Entrez le nombre de places et les deux prix.'
    : null;

  const close = () => {
    setForm(empty);
    setTried(false);
    onClose();
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problem || !numbers) return;
    setSaving(true);
    try {
      const last = Math.max(0, ...positions.map((p) => p.display_order ?? 0));
      await create('positions', { type, ...numbers, display_order: last + 1, available: true });
      toast.success('Espace ajouté', type);
      close();
    } catch {
      notSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={add} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>Nouvel espace</DialogTitle>
            <DialogDescription>Il sera proposé dans les réservations et sur le plan de salle.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="new-type">Nom</Label>
            <Input id="new-type" maxLength={50} placeholder="Terrasse, Parasol, Cabane…" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            {FIELDS.map(({ field, label, unit }) => (
              <NumberField
                key={field}
                label={label}
                unit={unit}
                value={form[field]}
                invalid={tried && toNumber(field, form[field]) === null}
                onChange={(value) => setForm({ ...form, [field]: value })}
              />
            ))}
          </div>
          {tried && problem && <p role="alert" className="text-sm font-medium text-error-ink">{problem}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>Annuler</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Ajout…' : 'Ajouter'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Areas of the club, places and prices. The name is not editable: reservations
 * store it. firestore.rules let administrators alone change this list.
 */
export function PositionSettings({ onUnsaved }: { onUnsaved?: (unsaved: boolean) => void }) {
  const { role } = useAuth();
  const { subscribe, update, remove } = useFirestore();
  const [positions, setPositions] = useState<Position[] | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [draft, setDraft] = useState<Record<string, Fields>>({});
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const canEdit = role === USER_ROLES.ADMIN;

  useEffect(() => subscribe<Position>('positions', (data) => setPositions(
    data.filter((p) => p.type?.trim()).sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0) || a.type.localeCompare(b.type, 'fr')),
  ), [], () => setUnreadable(true)), [subscribe]);

  const changed = (positions ?? []).filter((p) => {
    const before = toText(p);
    return draft[p.id] && FIELDS.some(({ field }) => draft[p.id][field] !== before[field]);
  });
  const invalid = changed.some((p) => !toNumbers(draft[p.id]));
  const unsaved = changed.length > 0;
  useEffect(() => onUnsaved?.(unsaved), [unsaved, onUnsaved]);

  const save = async () => {
    setSaving(true);
    try {
      await Promise.all(changed.map((p) => update<Position>('positions', p.id, toNumbers(draft[p.id]) ?? {})));
      setDraft({});
      toast.success('Places et prix enregistrés', 'Ils comptent dès maintenant sur le site et les téléphones.');
    } catch {
      notSaved();
    } finally {
      setSaving(false);
    }
  };

  const drop = async (p: Position) => {
    const ok = await confirmAction({
      title: `Supprimer « ${p.type} » ?`,
      description: 'Cet espace ne sera plus proposé. Les réservations déjà faites ne changent pas.',
      confirmLabel: 'Supprimer',
      destructive: true,
    });
    if (!ok) return;
    try {
      await remove('positions', p.id);
      toast.success('Espace supprimé', p.type);
    } catch {
      notSaved();
    }
  };

  return (
    <Panel
      title="Positions et tarifs"
      description={canEdit ? 'Nombre de places et prix par personne, pour chaque espace.' : 'Seul un administrateur peut changer ces prix.'}
      // Without the list, a name already taken could not be refused.
      actions={canEdit && <Button variant="outline" disabled={!positions || unreadable} onClick={() => setAdding(true)}><Plus aria-hidden="true" />Ajouter</Button>}
      bodyClassName="p-0 sm:p-0"
    >
      {unreadable ? (
        <EmptyState compact icon={CloudOff} title="Les espaces n'ont pas pu être lus" description="Vérifiez la connexion, puis rechargez la page." />
      ) : positions === null ? (
        <div className="space-y-3 p-5">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : positions.length === 0 ? (
        <EmptyState compact icon={MapPin} title="Aucun espace" description="Ajoutez vos terrasses, parasols et cabanes pour prendre des réservations." />
      ) : (
        <ul className="divide-y divide-border/70">
          {positions.map((p) => {
            const fields = draft[p.id] ?? toText(p);
            return (
              <li key={p.id} className="grid items-end gap-x-4 gap-y-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] sm:px-6">
                <div className="flex min-w-0 items-center justify-between gap-3 self-center">
                  <p className="min-w-0 font-heading text-lg font-semibold leading-tight">{p.type}</p>
                  {canEdit && (
                    <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:bg-error-soft hover:text-error-ink" aria-label={`Supprimer ${p.type}`} title="Supprimer" onClick={() => void drop(p)}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  )}
                </div>
                {canEdit ? (
                  <div className="grid grid-cols-3 gap-3">
                    {FIELDS.map(({ field, label, unit }) => (
                      <NumberField
                        key={field}
                        label={label}
                        unit={unit}
                        value={fields[field]}
                        invalid={toNumber(field, fields[field]) === null}
                        onChange={(value) => setDraft((all) => ({ ...all, [p.id]: { ...fields, [field]: value } }))}
                      />
                    ))}
                  </div>
                ) : (
                  <dl className="grid grid-cols-3 gap-3">
                    {FIELDS.map(({ field, label, unit }) => (
                      <div key={field}>
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="font-heading text-lg font-semibold">{fields[field]} {unit && <span className="text-xs text-muted-foreground">{unit}</span>}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <AnimatePresence>
        {unsaved && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="sticky bottom-3 z-10 mx-3 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-popover p-3 pl-4 shadow-level-4"
          >
            <p role="status" className={cn('text-sm font-semibold', invalid && 'text-error-ink')}>
              {invalid ? 'Entrez des nombres, sans signe moins.' : `${changed.length} espace${changed.length > 1 ? 's' : ''} à enregistrer`}
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" disabled={saving} onClick={() => setDraft({})}>Annuler</Button>
              <Button disabled={saving || invalid} onClick={() => void save()}>
                {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
                Enregistrer
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AddPosition open={adding} onClose={() => setAdding(false)} positions={positions ?? []} />
    </Panel>
  );
}
