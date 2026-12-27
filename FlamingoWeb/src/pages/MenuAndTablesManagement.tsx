import { useSearchParams } from 'react-router-dom';
import { UtensilsCrossed } from 'lucide-react';
import { PageHeader, Segmented } from '@/components/ui/page';
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard';
import { DessertSettings } from './menu/DessertSettings';
import { MenuEditor } from './menu/MenuEditor';
import { TableSettings } from './menu/TableSettings';

const VIEWS = [
  { value: 'carte', label: 'Carte' },
  { value: 'tables', label: 'Tables' },
  { value: 'desserts', label: 'Desserts' },
] as const;
type View = (typeof VIEWS)[number]['value'];

/** Each part has its own address: /menu-tables?vue=tables. */
export default function MenuAndTablesManagement() {
  const [params, setParams] = useSearchParams();
  const { setUnsaved, leave } = useUnsavedGuard("Les places et les prix modifiés n'ont pas été enregistrés.");
  const view: View = VIEWS.find((v) => v.value === params.get('vue'))?.value ?? 'carte';

  const open = async (next: View) => {
    if (next !== view && (await leave())) setParams({ vue: next }, { replace: true });
  };

  return (
    <div className="stagger space-y-6">
      <PageHeader
        icon={UtensilsCrossed}
        title="Menus & tables"
        description="Ce que vos clients commandent, et où ils s'installent."
        actions={<Segmented label="Partie à régler" value={view} onChange={(next) => void open(next)} options={[...VIEWS]} className="w-full sm:w-auto" />}
      />
      <div key={view} className="animate-rise">
        {view === 'carte' && <MenuEditor />}
        {view === 'tables' && <TableSettings onUnsaved={setUnsaved} />}
        {view === 'desserts' && <DessertSettings />}
      </div>
    </div>
  );
}
