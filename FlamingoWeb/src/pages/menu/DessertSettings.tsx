import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { CountUp } from '@/components/ui/count-up';
import { Counter } from '@/components/ui/counter';
import { notSaved, toast } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { db } from '@/lib/firebase';
import { USER_ROLES } from '../../../shared/constants';

interface Ratio {
  dishes: number;
  persons: number;
}

const EXAMPLES = [1, 2, 3, 4, 6, 8, 10, 12];

/** How many dessert plates the kitchen prepares for a table. Used by the kitchen page. */
export function DessertSettings() {
  const { role } = useAuth();
  const [saved, setSaved] = useState<Ratio | null>(null);
  const [draft, setDraft] = useState<Ratio | null>(null);
  const [saving, setSaving] = useState(false);
  const canEdit = role === USER_ROLES.ADMIN;

  useEffect(() => {
    getDoc(doc(db, 'settings', 'app_config'))
      .then((snapshot) => setSaved({
        dishes: Math.max(1, Number(snapshot.data()?.dessert_ratio_dishes) || 1),
        persons: Math.max(1, Number(snapshot.data()?.dessert_ratio_persons) || 3),
      }))
      .catch(() => toast.error("Le réglage des desserts n'a pas pu être lu", 'Vérifiez la connexion, puis rechargez la page.'));
  }, []);

  if (!saved) return <Skeleton className="h-72" />;
  const ratio = draft ?? saved;
  const changed = ratio.dishes !== saved.dishes || ratio.persons !== saved.persons;

  const save = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'app_config'), { dessert_ratio_dishes: ratio.dishes, dessert_ratio_persons: ratio.persons, updatedAt: Timestamp.now() }, { merge: true });
      setSaved(ratio);
      setDraft(null);
      toast.success('Desserts enregistrés', 'La cuisine voit le nouveau calcul.');
    } catch {
      notSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      title="Desserts par table"
      description={canEdit ? 'La cuisine reçoit le nombre de plats à préparer, calculé selon le nombre de personnes.' : 'Seul un administrateur peut changer ce calcul.'}
      bodyClassName="space-y-6"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 text-base font-medium">
        {canEdit ? <Counter large min={1} label="plats" value={ratio.dishes} onChange={(dishes) => setDraft({ ...ratio, dishes })} /> : <strong className="font-heading text-3xl">{ratio.dishes}</strong>}
        <span>plat{ratio.dishes > 1 ? 's' : ''} de dessert pour</span>
        {canEdit ? <Counter large min={1} label="personnes" value={ratio.persons} onChange={(persons) => setDraft({ ...ratio, persons })} /> : <strong className="font-heading text-3xl">{ratio.persons}</strong>}
        <span>personne{ratio.persons > 1 ? 's' : ''}</span>
        {canEdit && (
          <Button className="sm:ml-auto" disabled={!changed || saving} onClick={() => void save()}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Button>
        )}
      </div>

      <div>
        <h3 className="font-sans text-sm font-semibold">Ce que cela donne</h3>
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {EXAMPLES.map((people) => (
            <li key={people} className="rounded-2xl bg-muted px-3 py-3 text-center">
              <p className="font-heading text-2xl font-bold text-primary-ink"><CountUp value={Math.ceil(people / ratio.persons) * ratio.dishes} /></p>
              <p className="text-xs text-muted-foreground">pour {people} personne{people > 1 ? 's' : ''}</p>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}
