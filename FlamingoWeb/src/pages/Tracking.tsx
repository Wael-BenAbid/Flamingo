import { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { Ban, Clock, CloudOff, Monitor, MonitorSmartphone, Search, Smartphone, Wifi } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AccessRequests, RoleSelect } from '../components/AccessRequests';
import { setPersonRole } from '../lib/access';
import { ROLE_LABEL } from '../lib/roles';
import type { StaffRole } from '../../shared/constants';
import { db } from '../lib/firebase';
import { logAudit } from '../lib/auditLogger';
import {
  formatLastSeen, formatMinutes, isOnline, lastDays, listPeople, minutesOn,
  type BlockedUser, type Device, type Person, type StaffMember,
} from '../lib/tracking';
import { cn } from '../lib/utils';
import { BarChart } from '@/components/ui/bar-chart';
import { Button } from '@/components/ui/button';
import { confirmAction, toast } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { Meter } from '@/components/ui/meter';
import { EmptyState, KpiCard, PageHeader, Panel, Segmented } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { Initials } from '@/components/ui/user-avatar';

const PLATFORM_LABEL = { web: 'Web', android: 'Android', ios: 'iPhone' } as const;

type Filter = 'all' | 'online' | 'offline' | 'blocked';

/** Live copy of a collection; `null` until the server or the cache answers. */
function useLiveCollection<T extends { id: string }>(path: string, attempt: number) {
  const [state, setState] = useState<{ items: T[] | null; failed: boolean }>({ items: null, failed: false });
  useEffect(() => {
    setState({ items: null, failed: false });
    return onSnapshot(
      collection(db, path),
      (snap) => setState({
        items: snap.docs.map((d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id }) as T),
        failed: false,
      }),
      () => setState({ items: null, failed: true }),
    );
  }, [path, attempt]);
  return state;
}

export default function Tracking() {
  const { user, role } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const devices = useLiveCollection<Device>('devices', attempt);
  const blocked = useLiveCollection<BlockedUser>('blocked_users', attempt);
  const staff = useLiveCollection<StaffMember>('workers', attempt);
  const admins = useLiveCollection<StaffMember>('admin', attempt);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  // "Online" depends on the time, not only on new data.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => setNow(Date.now()), [devices.items]);

  const failed = devices.failed || blocked.failed || staff.failed || admins.failed;
  const loading = !failed && (!devices.items || !blocked.items || !staff.items || !admins.items);

  const people = useMemo(
    () => listPeople(devices.items ?? [], staff.items ?? [], blocked.items ?? [], now, admins.items ?? []),
    [devices.items, staff.items, blocked.items, admins.items, now],
  );

  const days = useMemo(() => lastDays(7, new Date(now)), [now]);
  const today = days[days.length - 1];
  const blockedUids = new Set(people.filter((p) => p.blocked).map((p) => p.uid));
  const onlineDevices = (devices.items ?? []).filter((d) => !blockedUids.has(d.uid) && isOnline(d, now));
  const onlineWeb = onlineDevices.filter((d) => d.platform === 'web').length;

  const usage = days.map((day) => {
    const date = new Date(`${day}T12:00:00`);
    return {
      key: day,
      label: date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }),
      fullLabel: date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }),
      value: minutesOn(devices.items ?? [], [day]) / 60,
      highlight: day === today,
    };
  });
  const mostActive = people
    .map((p) => ({ person: p, minutes: minutesOn(p.devices, days) }))
    .filter((p) => p.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 5);

  const matches = (p: Person, f: Filter) =>
    f === 'all' || (f === 'online' ? p.online : f === 'blocked' ? p.blocked : !p.online && !p.blocked);
  const count = (f: Filter) => people.filter((p) => matches(p, f)).length;
  const term = search.trim().toLowerCase();
  const shown = people.filter((p) =>
    matches(p, filter) && (!term || p.name.toLowerCase().includes(term) || p.email?.toLowerCase().includes(term)));

  const toggleAccess = async (person: Person) => {
    if (!user) return;
    const turnOff = !person.blocked;
    if (turnOff) {
      const ok = await confirmAction({
        title: `Désactiver l'accès de ${person.name} ?`,
        description: 'Cette personne sera déconnectée de tous ses appareils et ne pourra plus lire ni modifier les données. Vous pourrez la réactiver à tout moment.',
        confirmLabel: "Désactiver l'accès",
        cancelLabel: 'Annuler',
        destructive: true,
      });
      if (!ok) return;
    }
    setBusyUid(person.uid);
    try {
      const ref = doc(db, 'blocked_users', person.uid);
      if (turnOff) {
        await setDoc(ref, { name: person.name, email: person.email, blockedAt: serverTimestamp(), blockedBy: user.uid });
      } else {
        await deleteDoc(ref);
      }
      void logAudit(user, role, turnOff ? 'update-access-off' : 'update-access-on', {
        collection: 'blocked_users', documentId: person.uid, details: { nom: person.name },
      });
      toast.success(turnOff ? `Accès de ${person.name} désactivé` : `Accès de ${person.name} réactivé`);
    } catch {
      toast.error("L'accès n'a pas été modifié", 'Vérifiez la connexion, puis réessayez.');
    } finally {
      setBusyUid(null);
    }
  };

  const changeRole = async (person: Person, nextRole: StaffRole) => {
    if (!user || nextRole === person.role) return;
    const ok = await confirmAction({
      title: `${person.name} : ${ROLE_LABEL[nextRole]} ?`,
      description: nextRole === 'none'
        ? "Cette personne n'aura plus accès à l'application et devra refaire une demande."
        : nextRole === 'admin'
          ? 'Un administrateur voit tout, salaires compris, et peut supprimer des données.'
          : 'Le changement est immédiat sur le site, et à la prochaine ouverture sur téléphone.',
      confirmLabel: 'Changer le rôle',
      cancelLabel: 'Annuler',
      destructive: nextRole === 'none',
    });
    if (!ok) return;
    setBusyUid(person.uid);
    try {
      await setPersonRole(person, nextRole, (staff.items ?? []).some((s) => s.id === person.uid));
      void logAudit(user, role, 'update-role', {
        collection: 'workers', documentId: person.uid, details: { nom: person.name, role: nextRole },
      });
      toast.success(`${person.name} : ${ROLE_LABEL[nextRole]}`);
    } catch {
      toast.error("Le rôle n'a pas été changé", 'Vérifiez la connexion, puis réessayez.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="stagger space-y-6">
      <PageHeader
        icon={MonitorSmartphone}
        title="Tracking & métriques"
        description="Qui est connecté, sur quel appareil, et qui garde l'accès."
      />

      {failed ? (
        <Panel>
          <EmptyState
            icon={CloudOff}
            title="Appareils non chargés"
            description="Vérifiez la connexion, puis réessayez."
            action={<Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>Réessayer</Button>}
          />
        </Panel>
      ) : (
        <>
          {!loading && <AccessRequests staff={staff.items ?? []} />}

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <KpiCard label="Personnes en ligne" value={count('online')} icon={Wifi} tone="success" loading={loading} />
            <KpiCard label="Appareils web" value={onlineWeb} hint="En ligne maintenant" icon={Monitor} loading={loading} />
            <KpiCard label="Appareils mobiles" value={onlineDevices.length - onlineWeb} hint="En ligne maintenant" icon={Smartphone} loading={loading} />
            <KpiCard label="Accès désactivés" value={count('blocked')} icon={Ban} tone={count('blocked') > 0 ? 'danger' : 'neutral'} loading={loading} />
          </div>

          <Panel title="Personnes et appareils" description="« En ligne » : application ouverte à l'écran au cours des 5 dernières minutes." bodyClassName="p-0 sm:p-0">
            <div className="flex flex-col gap-3 p-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
              <Segmented
                label="Filtrer les personnes"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'Tous', count: count('all') },
                  { value: 'online', label: 'En ligne', count: count('online') },
                  { value: 'offline', label: 'Hors ligne', count: count('offline') },
                  { value: 'blocked', label: 'Désactivés', count: count('blocked') },
                ]}
              />
              <div className="relative w-full lg:max-w-xs">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  type="search"
                  className="pl-10"
                  placeholder="Nom ou e-mail…"
                  aria-label="Rechercher une personne"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            {loading ? (
              <div className="space-y-4 px-5 pb-5 sm:px-6" aria-busy="true">
                {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}
              </div>
            ) : shown.length === 0 ? (
              <EmptyState compact icon={MonitorSmartphone} title="Aucune personne dans cette liste" />
            ) : (
              <ul className="divide-y divide-border/70 border-t border-border/70">
                {shown.map((person) => (
                  <PersonRow
                    key={person.uid}
                    person={person}
                    now={now}
                    today={today}
                    isSelf={person.uid === user?.uid}
                    busy={busyUid === person.uid}
                    onToggle={() => void toggleAccess(person)}
                    onRole={(next) => void changeRole(person, next)}
                  />
                ))}
              </ul>
            )}
          </Panel>

          <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
            <Panel className="xl:col-span-2" title="Temps d'utilisation" description="Heures d'application ouverte, tous appareils, sur 7 jours">
              {loading ? <Skeleton className="h-44" /> : (
                <BarChart data={usage} valueLabel="Heures" formatValue={(v) => formatMinutes(Math.round(v * 60))} />
              )}
            </Panel>
            <Panel title="Les plus actifs" description="Temps cumulé sur 7 jours">
              {loading ? <Skeleton className="h-44" /> : mostActive.length === 0 ? (
                <EmptyState compact icon={Clock} title="Pas encore de mesure" />
              ) : (
                <ol className="space-y-4">
                  {mostActive.map(({ person, minutes }) => (
                    <li key={person.uid} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate font-medium">{person.name}</span>
                        <span className="shrink-0 font-semibold tabular-nums">{formatMinutes(minutes)}</span>
                      </div>
                      <Meter share={minutes / mostActive[0].minutes} tone="bg-primary-gradient" className="h-2" />
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}

function PersonRow({ person, now, today, isSelf, busy, onToggle, onRole }: {
  person: Person;
  now: number;
  today: string;
  isSelf: boolean;
  busy: boolean;
  onToggle: () => void;
  onRole: (role: StaffRole) => void;
}) {
  // Every browser that was ever used is a device: the latest ones say enough.
  const [every, setEvery] = useState(false);
  const devices = every ? person.devices : person.devices.slice(0, 3);
  const more = person.devices.length - devices.length;
  const status = person.blocked
    ? { label: 'Accès désactivé', className: 'bg-error-soft text-error-ink' }
    : person.online
      ? { label: 'En ligne', className: 'bg-success-soft text-success-ink' }
      : { label: 'Hors ligne', className: 'bg-muted text-muted-foreground' };

  return (
    <li className="flex flex-col gap-4 px-5 py-4 sm:px-6 xl:flex-row xl:items-center xl:gap-6">
      <div className="flex min-w-0 items-center gap-3 xl:w-80 xl:shrink-0">
        <span className="relative shrink-0">
          <Initials name={person.name} className={cn('h-11 w-11', !person.online && 'bg-muted text-muted-foreground')} />
          {person.online && (
            <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full bg-card" aria-hidden="true">
              <span className="h-2.5 w-2.5 animate-twinkle rounded-full bg-success" />
            </span>
          )}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold text-foreground">{person.name}</p>
            <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold', status.className)}>{status.label}</span>
          </div>
          <p className="truncate text-sm text-muted-foreground">
            {ROLE_LABEL[person.role as StaffRole] ?? ROLE_LABEL.none}{person.email ? ` · ${person.email}` : ''}
          </p>
        </div>
      </div>

      <div className="min-w-0 flex-1">
        {person.devices.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun appareil vu pour l'instant</p>
        ) : (
          <ul className="space-y-2">
            {devices.map((device) => {
              const Icon = device.platform === 'web' ? Monitor : Smartphone;
              const online = !person.blocked && isOnline(device, now);
              const minutes = device.minutesByDay?.[today] ?? 0;
              return (
                <li key={device.id} className="flex items-start gap-2.5 text-sm">
                  <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', online ? 'text-success-ink' : 'text-muted-foreground')} aria-hidden />
                  <div className="min-w-0">
                    <p className="text-foreground">{device.deviceName} <span className="text-muted-foreground">({PLATFORM_LABEL[device.platform]}{device.appVersion ? `, version ${device.appVersion}` : ''})</span></p>
                    <p className="text-muted-foreground">
                      {online ? 'En ligne' : formatLastSeen(device.lastSeenAt?.toMillis() ?? 0, now)}
                      {minutes > 0 && ` · ${formatMinutes(minutes)} aujourd'hui`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {more > 0 && (
          <Button variant="ghost" size="sm" className="-ml-2 mt-1 text-muted-foreground" onClick={() => setEvery(true)}>
            {more > 1 ? `Voir ${more} autres appareils` : 'Voir un autre appareil'}
          </Button>
        )}
      </div>

      {isSelf ? (
        <p className="shrink-0 text-sm font-medium text-muted-foreground">Votre compte</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:flex xl:shrink-0">
          <RoleSelect
            label={`Rôle de ${person.name}`}
            value={person.role as StaffRole}
            disabled={busy || person.blocked}
            onChange={onRole}
            className="sm:w-44"
          />
          <Button
            variant="outline"
            className={cn('px-3', !person.blocked && 'text-error-ink hover:text-error-ink')}
            disabled={busy}
            onClick={onToggle}
            aria-label={`${person.blocked ? 'Réactiver' : 'Désactiver'} l'accès de ${person.name}`}
          >
            {person.blocked ? "Réactiver l'accès" : "Désactiver l'accès"}
          </Button>
        </div>
      )}
    </li>
  );
}
