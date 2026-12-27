import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SETTINGS_ITEM, groupsForFeatures } from '@/components/layout/navigation';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Panel } from '@/components/ui/page';
import { useAuth } from '@/context/AuthContext';
import { ROLE_LABEL } from '@/lib/roles';
import { STAFF_FEATURE_ACCESS, USER_ROLES, type StaffRole } from '../../../shared/constants';

const ROLES = (Object.values(USER_ROLES) as StaffRole[]).filter((role) => role !== USER_ROLES.NONE);

const pagesOf = (role: StaffRole) => {
  const allowed = STAFF_FEATURE_ACCESS[role];
  return [...groupsForFeatures(allowed).flatMap((group) => group.items), ...(allowed.includes(SETTINGS_ITEM.feature) ? [SETTINGS_ITEM] : [])];
};

/** Read from the list that really opens the pages, so it is always true. */
export function RoleSettings() {
  const { role: myRole, isOwner } = useAuth();
  return (
    <Panel
      title="Rôles et accès"
      description={isOwner
        ? 'Vous seul acceptez les nouvelles personnes et choisissez leur rôle.'
        : 'Le propriétaire accepte les nouvelles personnes et choisit leur rôle.'}
      actions={isOwner && (
        <Link to="/tracking" className={buttonVariants({ variant: 'primary' })}>
          Changer un rôle
          <ArrowRight aria-hidden="true" />
        </Link>
      )}
      bodyClassName="p-0 sm:p-0"
    >
      <ul className="divide-y divide-border/70">
        {ROLES.map((role) => (
          <li key={role} className="grid gap-3 px-5 py-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:px-6">
            <div>
              <p className="font-heading text-lg font-semibold leading-tight">{ROLE_LABEL[role]}</p>
              {role === myRole && <Badge variant="brand" className="mt-1.5">Votre rôle</Badge>}
            </div>
            <ul className="flex flex-wrap gap-1.5" aria-label={`Pages du rôle ${ROLE_LABEL[role]}`}>
              {pagesOf(role).map(({ label, icon: Icon }) => (
                <li key={label} className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-muted px-2.5 text-sm font-medium">
                  <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
