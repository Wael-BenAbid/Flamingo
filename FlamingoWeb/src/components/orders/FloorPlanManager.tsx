import { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { confirmAction, toast } from '@/components/ui/feedback';
import { cn } from '@/lib/utils';
import { resolveLayout, sameLayout, type PlanLayout } from '@/lib/floor-plan';
import { FloorPlanEditor } from './FloorPlan';

interface PlanArea {
  id: string;
  type: string;
  count: number;
  layout?: unknown;
}

/** One editable plan per area, with that area's own table numbers. */
export function FloorPlanManager({
  areas,
  onSave,
}: {
  areas: PlanArea[];
  onSave: (areaId: string, layout: PlanLayout) => Promise<void>;
}) {
  const [areaId, setAreaId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PlanLayout | null>(null);
  const [saving, setSaving] = useState(false);

  const area = areas.find((a) => a.id === areaId) ?? areas[0];
  if (!area) return null;

  const count = Math.max(0, Number(area.count) || 0);
  const saved = resolveLayout(count, area.layout);
  // Re-resolved so a table added or removed meanwhile is reflected in the draft.
  const layout = draft ? resolveLayout(count, draft) : saved;
  const dirty = !!draft && !sameLayout(layout, saved);

  const changeArea = async (id: string) => {
    if (id === area.id) return;
    if (dirty) {
      const ok = await confirmAction({
        title: 'Abandonner les modifications ?',
        description: `Le plan « ${area.type} » n'est pas enregistré.`,
        confirmLabel: 'Abandonner',
        cancelLabel: 'Continuer à modifier',
        destructive: true,
      });
      if (!ok) return;
    }
    setDraft(null);
    setAreaId(id);
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave(area.id, layout);
      setDraft(null);
      toast.success('Plan enregistré', area.type);
    } catch {
      toast.error("Le plan n'a pas été enregistré", 'Vérifiez la connexion puis réessayez.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="plan-title" className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <h2 id="plan-title" className="text-base font-semibold">Plan de salle</h2>
      <p className="text-sm text-muted-foreground">
        Glissez une table pour la déplacer, ou touchez-la puis touchez une case. Sur une case occupée, les deux tables s'échangent.
      </p>

      <div role="group" aria-label="Espace à modifier" className="mt-4 flex gap-1 overflow-x-auto rounded-full bg-secondary p-1 [scrollbar-width:none]">
        {areas.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => changeArea(a.id)}
            aria-current={a.id === area.id ? 'true' : undefined}
            className={cn(
              'h-11 shrink-0 whitespace-nowrap rounded-full px-5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              a.id === area.id ? 'bg-coral-strong text-white' : 'text-navy hover:bg-card',
            )}
          >
            {a.type}
          </button>
        ))}
      </div>

      <div className="mt-4 max-w-2xl">
        {count > 0 ? (
          <>
            <FloorPlanEditor key={area.id} area={area.type} layout={layout} onChange={setDraft} />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button onClick={save} disabled={!dirty || saving}>
                <Save aria-hidden />
                {saving ? 'Enregistrement…' : 'Enregistrer le plan'}
              </Button>
              <Button variant="outline" onClick={() => setDraft(resolveLayout(count))} disabled={saving}>
                <RotateCcw aria-hidden />
                Disposition par défaut
              </Button>
              {dirty && <p className="text-sm text-warning-ink" role="status">Modifications non enregistrées</p>}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Cet espace n'a pas encore de table. Ajoutez-en dans « Positions & Tarifs ».</p>
        )}
      </div>
    </section>
  );
}
