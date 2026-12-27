import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore';
import { FloorPlanManager } from '@/components/orders/FloorPlanManager';
import { Button } from '@/components/ui/button';
import { notSaved, toast } from '@/components/ui/feedback';
import { NumberField } from '@/components/ui/number-field';
import { Panel } from '@/components/ui/page';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { parseAmount } from '@/lib/amount';
import { db } from '@/lib/firebase';
import { USER_ROLES } from '../../../shared/constants';
import { PositionSettings } from '../settings/PositionSettings';

interface Area {
  id: string;
  type: string;
  count: number;
  display_order?: number;
  /** Saved floor plan, see lib/floor-plan. */
  layout?: unknown;
}

/** Tables numbered 1, 2, 3… for a club without areas. The order page ignores it otherwise. */
function PlainTables() {
  const [count, setCount] = useState('');
  const [saving, setSaving] = useState(false);
  const total = parseAmount(count);

  useEffect(() => {
    getDoc(doc(db, 'settings', 'app_config'))
      .then((snapshot) => setCount(String(Number(snapshot.data()?.total_tables_count) || 0)))
      .catch(() => undefined);
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'app_config'), { total_tables_count: total, updatedAt: Timestamp.now() }, { merge: true });
      toast.success('Nombre de tables enregistré');
    } catch {
      notSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel title="Tables sans espace" description="Pas besoin d'espaces ? Donnez seulement le nombre de tables, numérotées à partir de 1.">
      <div className="flex max-w-sm items-end gap-3">
        <div className="flex-1"><NumberField label="Nombre de tables" value={count} onChange={setCount} /></div>
        <Button onClick={() => void save()} disabled={saving || total === null || !Number.isInteger(total)}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Button>
      </div>
    </Panel>
  );
}

export function TableSettings({ onUnsaved }: { onUnsaved: (unsaved: boolean) => void }) {
  const { role } = useAuth();
  const { subscribe, update } = useFirestore();
  const [areas, setAreas] = useState<Area[] | null>(null);
  const isAdmin = role === USER_ROLES.ADMIN;

  useEffect(() => subscribe<Area>('positions', (data) => setAreas(
    data.filter((a) => a.type?.trim()).sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0) || a.type.localeCompare(b.type, 'fr')),
  )), [subscribe]);

  return (
    <div className="space-y-5">
      {/* firestore.rules let administrators alone change the areas and the settings. */}
      {isAdmin && !!areas?.length && <FloorPlanManager areas={areas} onSave={(id, layout) => update('positions', id, { layout })} />}
      <PositionSettings onUnsaved={onUnsaved} />
      {isAdmin && areas?.length === 0 && <PlainTables />}
    </div>
  );
}
