import { useState, type ReactNode } from 'react';
import { CloudOff, Package, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, PageHeader, Panel } from '@/components/ui/page';
import type { Ingredient, Purchase } from '@/lib/ingredients';
import { IngredientDialog, PurchaseDialog } from './IngredientDialogs';
import { Ingredients } from './Ingredients';
import { Purchases } from './Purchases';
import { usePantry } from './usePantry';

/** « Ingrédients » and « Achats », which share the same data. */
export function KitchenStock({ view, tabs }: { view: 'ingredients' | 'achats'; tabs: ReactNode }) {
  const pantry = usePantry();
  const [ingredient, setIngredient] = useState<Ingredient | 'new' | null>(null);
  const [purchase, setPurchase] = useState<Purchase | 'new' | null>(null);
  const shopping = view === 'achats';
  const label = shopping ? 'Achats du matin' : 'Ajouter un ingrédient';
  const none = !pantry.ingredients?.length;

  return (
    <div className="stagger flex flex-col gap-6">
      <PageHeader
        beside
        icon={Package}
        title="Stock"
        description={shopping ? 'Ce que le gérant achète, et ce qui reste à payer.' : "Ce que la cuisine achète, avec son prix habituel."}
        actions={(
          <Button size="lg" className="px-5 text-sm max-sm:w-12 max-sm:px-0" aria-label={label} disabled={pantry.loading || (shopping && none)} onClick={() => (shopping ? setPurchase('new') : setIngredient('new'))}>
            <Plus aria-hidden="true" /><span className="max-sm:hidden">{label}</span>
          </Button>
        )}
      />
      {tabs}
      {pantry.unreadable ? (
        <Panel><EmptyState icon={CloudOff} title="Les achats n'ont pas pu être lus" description="Vérifiez la connexion, puis rechargez la page." /></Panel>
      ) : shopping ? (
        <Purchases pantry={pantry} onEdit={setPurchase} />
      ) : (
        <Ingredients pantry={pantry} onEdit={setIngredient} />
      )}
      {ingredient && <IngredientDialog ingredient={ingredient === 'new' ? null : ingredient} ingredients={pantry.ingredients ?? []} onClose={() => setIngredient(null)} />}
      {purchase && <PurchaseDialog purchase={purchase === 'new' ? null : purchase} ingredients={pantry.ingredients ?? []} today={pantry.today} onClose={() => setPurchase(null)} />}
    </div>
  );
}
