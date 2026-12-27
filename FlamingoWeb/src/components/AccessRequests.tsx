import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { logAudit } from '../lib/auditLogger';
import { refuseRequest, setPersonRole, watchRequests, type AccessRequest } from '../lib/access';
import { ROLE_LABEL } from '../lib/roles';
import { formatLastSeen, type StaffMember } from '../lib/tracking';
import { USER_ROLES, type StaffRole } from '../../shared/constants';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { confirmAction, toast } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/page';
import { Initials } from '@/components/ui/user-avatar';

const ROLES = Object.values(USER_ROLES) as StaffRole[];
const GRANTED = ROLES.filter((role) => role !== USER_ROLES.NONE);

export function RoleSelect({ label, value, onChange, disabled, empty = ROLE_LABEL.none, className = 'w-48' }: {
  label: string;
  value: StaffRole;
  onChange: (role: StaffRole) => void;
  disabled?: boolean;
  empty?: string;
  className?: string;
}) {
  return (
    <NativeSelect
      aria-label={label}
      className={className}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as StaffRole)}
    >
      <option value={USER_ROLES.NONE}>{empty}</option>
      {GRANTED.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
    </NativeSelect>
  );
}

/** People waiting to enter. Only the owner sees this list: firestore.rules refuses everyone else. */
export function AccessRequests({ staff }: { staff: StaffMember[] }) {
  const { user, role } = useAuth();
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<Record<string, StaffRole>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => watchRequests(setRequests, () => setFailed(true)), []);

  const run = async (request: AccessRequest, action: () => Promise<void>, done: string, audit: string) => {
    if (!user) return;
    setBusy(request.uid);
    try {
      await action();
      void logAudit(user, role, audit, {
        collection: 'access_requests', documentId: request.uid, details: { nom: request.name, email: request.email },
      });
      toast.success(done);
    } catch {
      toast.error("La demande n'a pas été traitée", 'Vérifiez la connexion, puis réessayez.');
    } finally {
      setBusy(null);
    }
  };

  const refuse = async (request: AccessRequest, name: string) => {
    if (!user) return;
    const ok = await confirmAction({
      title: `Refuser ${name} ?`,
      description: 'Ce compte ne pourra plus demander l\'accès. Vous pourrez le réactiver depuis la liste des personnes.',
      confirmLabel: 'Refuser',
      cancelLabel: 'Annuler',
      destructive: true,
    });
    if (ok) await run(request, () => refuseRequest(request, user.uid), `${name} refusé`, 'refuse-access');
  };

  if (failed) {
    return <p role="alert" className="text-sm text-error-ink">Demandes d'accès non chargées. Rechargez la page.</p>;
  }
  if (requests.length === 0) return null;

  return (
    <Panel
      title={`Demandes d'accès (${requests.length})`}
      description="Ces personnes ne voient rien tant que vous n'avez pas choisi leur rôle."
      bodyClassName="p-0 sm:p-0"
    >
      <ul className="divide-y divide-border/70">
        {requests.map((request) => {
          const name = request.name || request.email || 'Compte sans nom';
          const next = chosen[request.uid] ?? USER_ROLES.NONE;
          return (
            <li key={request.uid} className="flex flex-col gap-3 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <Initials name={name} className="bg-warning-soft text-warning-ink" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">{name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {request.email ?? 'Sans e-mail'} · {formatLastSeen(request.requestedAt?.toMillis() ?? 0, Date.now())}
                  </p>
                  {!request.emailVerified && (
                    <p className="text-sm text-error-ink">E-mail non vérifié : assurez-vous que c'est bien cette personne.</p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center lg:shrink-0">
                <RoleSelect
                  label={`Rôle pour ${name}`}
                  empty="Choisir un rôle"
                  className="max-sm:col-span-2 sm:w-48"
                  value={next}
                  disabled={busy === request.uid}
                  onChange={(value) => setChosen((all) => ({ ...all, [request.uid]: value }))}
                />
                <Button
                  disabled={busy === request.uid || next === USER_ROLES.NONE}
                  onClick={() => void run(
                    request,
                    () => setPersonRole({ ...request, name }, next, staff.some((s) => s.id === request.uid)),
                    `${name} : ${ROLE_LABEL[next]}`,
                    'accept-access',
                  )}
                >
                  Accepter
                </Button>
                <Button
                  variant="outline"
                  className="text-error-ink hover:text-error-ink"
                  disabled={busy === request.uid}
                  onClick={() => void refuse(request, name)}
                >
                  Refuser
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
