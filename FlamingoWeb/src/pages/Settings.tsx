import { useSearchParams } from 'react-router-dom';
import { Bell, Globe, MapPin, Palette, Settings as SettingsIcon, ShieldCheck, Smartphone, type LucideIcon } from 'lucide-react';
import { OwnerAccess } from '@/components/OwnerAccess';
import { AccentPicker, ModeCards, MotionSwitch } from '@/components/AppearanceSettings';
import { PageHeader, Panel } from '@/components/ui/page';
import { SectionNav } from '@/components/ui/section-nav';
import { useAuth } from '@/context/AuthContext';
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard';
import { NotificationSettings } from './settings/NotificationSettings';
import { PositionSettings } from './settings/PositionSettings';
import { RoleSettings } from './settings/RoleSettings';
import { ShowcaseSettings } from './settings/ShowcaseSettings';
import { USER_ROLES } from '../../shared/constants';

const SECTIONS = [
  { id: 'apparence', label: 'Apparence', hint: 'Thème, couleur, animations', icon: Palette },
  { id: 'positions', label: 'Positions et tarifs', hint: 'Places et prix du club', icon: MapPin },
  { id: 'vitrine', label: 'Page vitrine', hint: 'Ce que voient les clients', icon: Globe, adminOnly: true },
  { id: 'alertes', label: 'Alertes', hint: 'Messages, son, navigateur', icon: Bell },
  { id: 'roles', label: 'Rôles et accès', hint: 'Qui ouvre quelle page', icon: ShieldCheck },
  { id: 'application', label: 'Application mobile', hint: 'Version obligatoire', icon: Smartphone, ownerOnly: true },
] as const satisfies readonly { id: string; label: string; hint: string; icon: LucideIcon; ownerOnly?: boolean; adminOnly?: boolean }[];

type SectionId = (typeof SECTIONS)[number]['id'];

function AppearanceSection() {
  return (
    <Panel title="Apparence" description="Ces choix restent sur cet appareil : chacun règle son écran comme il veut." bodyClassName="space-y-8">
      <div className="space-y-3">
        <h3 className="font-sans text-sm font-semibold">Thème</h3>
        <ModeCards />
      </div>
      <div className="space-y-2">
        <h3 className="font-sans text-sm font-semibold">Couleur</h3>
        <AccentPicker className="max-w-sm" />
      </div>
      <div className="border-t border-border pt-6">
        <MotionSwitch hint="Coupez-les si l'appareil est lent, ou si le mouvement vous gêne." />
      </div>
    </Panel>
  );
}

/** Each section has its own address: /settings?section=alertes. */
export default function Settings() {
  const { isOwner, role } = useAuth();
  const [params, setParams] = useSearchParams();
  const { setUnsaved, leave } = useUnsavedGuard("Vos changements n'ont pas été enregistrés.");
  const sections = SECTIONS.filter((s) => (!('ownerOnly' in s) || isOwner) && (!('adminOnly' in s) || role === USER_ROLES.ADMIN));
  const current = sections.find((s) => s.id === params.get('section')) ?? sections[0];

  const open = async (id: SectionId) => {
    if (id !== current.id && (await leave())) setParams({ section: id }, { replace: true });
  };

  return (
    <div className="stagger space-y-6">
      <PageHeader icon={SettingsIcon} title="Paramètres" description="Votre écran, vos prix, vos alertes et les accès de l'équipe." />

      <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
        <SectionNav label="Sections des paramètres" items={sections} value={current.id} onChange={(id) => void open(id)} />
        <div key={current.id} className="min-w-0 max-w-4xl animate-rise">
          {current.id === 'apparence' && <AppearanceSection />}
          {current.id === 'positions' && <PositionSettings onUnsaved={setUnsaved} />}
          {current.id === 'vitrine' && <ShowcaseSettings onUnsaved={setUnsaved} />}
          {current.id === 'alertes' && <NotificationSettings />}
          {current.id === 'roles' && <RoleSettings />}
          {current.id === 'application' && <OwnerAccess />}
        </div>
      </div>
    </div>
  );
}
