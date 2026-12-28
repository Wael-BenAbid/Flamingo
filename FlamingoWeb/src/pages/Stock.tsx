import { useSearchParams } from 'react-router-dom';
import { Segmented } from '@/components/ui/page';
import Inventory from './Inventory';
import { KitchenStock } from './stock/Kitchen';

type View = 'produits' | 'ingredients' | 'achats';
const VIEWS: { value: View; label: string }[] = [
  { value: 'produits', label: 'Produits' },
  { value: 'ingredients', label: 'Ingrédients' },
  { value: 'achats', label: 'Achats' },
];

/** Products sold as they are, what the kitchen buys, and the shopping. */
export default function Stock() {
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find(({ value }) => value === params.get('vue'))?.value ?? 'produits';
  const tabs = (
    <Segmented label="Partie du stock" className="self-start max-sm:w-full" value={view} options={VIEWS} onChange={(next) => setParams(next === 'produits' ? {} : { vue: next }, { replace: true })} />
  );
  return view === 'produits' ? <Inventory tabs={tabs} /> : <KitchenStock view={view} tabs={tabs} />;
}
