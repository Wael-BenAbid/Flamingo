import { useState } from 'react';
import { deleteDoc, doc } from 'firebase/firestore';
import { Carrot, PackageCheck, Pencil, Scale, ShoppingBasket, Trash2, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { confirmAction, notSaved, toast } from '@/components/ui/feedback';
import { EmptyState, KpiCard, Panel } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { logAudit } from '@/lib/auditLogger';
import { db } from '@/lib/firebase';
import { bySection, expectedTotal, perGuest, quantityText, type Ingredient } from '@/lib/ingredients';
import { dtText } from '@/lib/money';
import { cn, plural } from '@/lib/utils';
import { USER_ROLES } from '../../../shared/constants';
import { CountDialog } from './IngredientDialogs';
import type { Pantry } from './usePantry';

/** What the kitchen has left, worked out from the shopping and the clients who came. */
export function Ingredients({ pantry, onEdit }: { pantry: Pantry; onEdit: (ingredient: Ingredient | 'new') => void }) {
  const { role, user } = useAuth();
  const [counting, setCounting] = useState<string | null>(null);
  const list = pantry.ingredients ?? [];
  const low = list.filter((i) => pantry.levels.get(i.id)?.low);
  const value = expectedTotal(list.map((i) => ({ price: i.price, quantity: pantry.levels.get(i.id)?.left ?? 0 })));
  const counted = list.find(({ id }) => id === counting);

  const drop = async (ingredient: Ingredient) => {
    const sure = await confirmAction({
      title: `Supprimer « ${ingredient.name} » ?`,
      description: 'Il disparaît de la liste. Les achats déjà enregistrés restent.',
      confirmLabel: 'Supprimer',
      destructive: true,
    });
    if (!sure) return;
    try {
      await deleteDoc(doc(db, 'ingredients', ingredient.id));
      void logAudit(user, role, 'delete-ingredient', { collection: 'ingredients', documentId: ingredient.id, details: { name: ingredient.name } });
      toast.success('Ingrédient supprimé', ingredient.name);
    } catch {
      notSaved();
    }
  };

  return (
    <>
      <div className="grid grid-cols-2 gap-3 max-sm:order-last sm:grid-cols-3 sm:gap-4">
        <KpiCard label="Ingrédients" value={list.length} icon={Carrot} loading={pantry.loading} />
        <KpiCard label="À racheter" value={low.length} icon={low.length > 0 ? ShoppingBasket : PackageCheck} tone={low.length > 0 ? 'warning' : 'success'} loading={pantry.loading} />
        <KpiCard className="max-sm:col-span-2" label="Valeur au prix habituel" value={value} format={(n) => Math.round(n).toLocaleString('fr-FR')} unit="DT" icon={Wallet} tone="brand" loading={pantry.loading} />
      </div>
      <Panel title="Ingrédients" description="Le reste est calculé : dernier comptage + achats − clients arrivés." bodyClassName={list.length && !pantry.loading ? 'p-0 sm:p-0' : undefined}>
        {pantry.loading ? (
          <div className="space-y-3" aria-busy="true">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : list.length === 0 ? (
          <EmptyState compact icon={Carrot} title="Aucun ingrédient" description="Ajoutez ce que vous achetez, avec son prix habituel : felfel, batata, dela3…" action={<Button onClick={() => onEdit('new')}>Ajouter un ingrédient</Button>} />
        ) : (
          <div className="divide-y divide-border/70">
            {bySection(list).map(({ id, name, about, items }) => (
              <section key={id}>
                <h3 className="flex items-baseline gap-2 bg-muted/60 px-5 py-2.5 font-heading text-sm font-bold text-foreground sm:px-6">
                  {name} <span className="font-sans text-xs font-medium text-muted-foreground">{about}</span>
                  <span className="ml-auto font-sans text-xs font-semibold text-muted-foreground">{plural(items.length, 'ingrédient')}</span>
                </h3>
                <ul className="divide-y divide-border/70" aria-label={name}>
                  {items.map((ingredient) => {
                    const level = pantry.levels.get(ingredient.id);
                    const each = perGuest(ingredient);
                    return (
                      <li key={ingredient.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 sm:px-6">
                        <div className="min-w-0 flex-1 basis-40">
                          <h4 className="truncate font-heading text-base font-semibold text-foreground">{ingredient.name}</h4>
                          <p className="text-xs text-muted-foreground">
                            {dtText(ingredient.price)} / {ingredient.unit}
                            {each > 0 && ` · ${quantityText(ingredient.portion, ingredient.unit)} pour ${plural(ingredient.portionGuests, 'client')}`}
                          </p>
                        </div>
                        <div className="text-right">
                          <p role="status" className={cn('font-heading text-xl font-bold tabular-nums', level?.low ? 'text-warning-ink' : 'text-foreground')}>
                            {quantityText(level?.left ?? 0, ingredient.unit)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {level?.low ? 'À racheter' : each > 0 ? `${plural(level?.people ?? 0, 'client')} depuis le comptage` : 'Au dernier comptage'}
                          </p>
                        </div>
                        <div className="flex gap-1.5 max-sm:w-full max-sm:justify-end">
                          <Button variant="tertiary" onClick={() => setCounting(ingredient.id)} aria-label={`Compter ${ingredient.name}`}><Scale aria-hidden="true" />Compter</Button>
                          <Button variant="ghost" size="icon" onClick={() => onEdit(ingredient)} aria-label={`Modifier ${ingredient.name}`}><Pencil aria-hidden="true" /></Button>
                          {role === USER_ROLES.ADMIN && <Button variant="ghost" size="icon" onClick={() => void drop(ingredient)} aria-label={`Supprimer ${ingredient.name}`}><Trash2 aria-hidden="true" /></Button>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Panel>
      {counted && <CountDialog ingredient={counted} left={pantry.levels.get(counted.id)?.left ?? 0} onClose={() => setCounting(null)} />}
    </>
  );
}
