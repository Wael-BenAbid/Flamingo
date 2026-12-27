import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { isToday, isYesterday } from 'date-fns';
import { ClipboardList, CloudOff, FileClock, Search } from 'lucide-react';
import { AuditEntries, type AuditEntry } from '@/components/AuditEntries';
import { Input } from '@/components/ui/input';
import { EmptyState, PageHeader, Segmented } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useFirestore } from '@/hooks/useFirestore';
import { describeAudit, type AuditKind } from '@/lib/audit-text';
import { db } from '@/lib/firebase';
import { normalizeKey } from '@/lib/menu';
import { capitalize, plural } from '@/lib/utils';

const LIMIT = 300;

const dayLabel = (date: Date) => {
  if (isToday(date)) return "Aujourd'hui";
  if (isYesterday(date)) return 'Hier';
  return capitalize(date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
};

export default function AuditLog() {
  const { subscribe } = useFirestore();
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [unreadable, setUnreadable] = useState(false);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<AuditKind | 'all'>('all');

  useEffect(() => onSnapshot(
    query(collection(db, 'audit_logs'), orderBy('timestamp', 'desc'), limit(LIMIT)),
    (snap) => {
      setEntries(snap.docs.map((d) => ({ ...(d.data() as Omit<AuditEntry, 'id'>), id: d.id })));
      setUnreadable(false);
    },
    () => setUnreadable(true),
  ), []);

  useEffect(() => subscribe<{ id: string; fullName: string }>('workers', (workers) =>
    setNames(new Map(workers.map((worker) => [worker.id, worker.fullName])))), [subscribe]);

  const described = useMemo(() => (entries ?? []).map((entry) => {
    const words = describeAudit(entry, (id) => names.get(id));
    return { entry, kind: words.kind, text: normalizeKey([entry.userName, words.label, words.section, words.details].join(' ')) };
  }), [entries, names]);

  const count = (of: AuditKind) => described.filter((item) => item.kind === of).length;
  const wanted = normalizeKey(search);
  const shown = described.filter((item) => (kind === 'all' || item.kind === kind) && item.text.includes(wanted));

  const days = new Map<string, AuditEntry[]>();
  for (const { entry } of shown) {
    const label = entry.timestamp ? dayLabel(entry.timestamp.toDate()) : "Aujourd'hui";
    days.set(label, [...(days.get(label) ?? []), entry]);
  }

  return (
    <div className="stagger space-y-6">
      <PageHeader icon={ClipboardList} title="Journal d'activité" description={`Qui a fait quoi, et quand. Les ${LIMIT} dernières actions.`} />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            className="pl-10"
            placeholder="Personne, action, client…"
            aria-label="Rechercher dans le journal"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Segmented
          label="Type d'action"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: 'Tout', count: described.length },
            { value: 'create', label: 'Ajouts', count: count('create') },
            { value: 'update', label: 'Modifications', count: count('update') },
            { value: 'delete', label: 'Suppressions', count: count('delete') },
            { value: 'other', label: 'Autres', count: count('other') },
          ]}
        />
      </div>

      {unreadable ? (
        <section className="panel">
          <EmptyState icon={CloudOff} title="Journal non chargé" description="Vérifiez la connexion, puis rechargez la page." />
        </section>
      ) : !entries ? (
        <section className="panel space-y-4 p-5 sm:p-6" aria-busy="true" aria-label="Chargement du journal">
          {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-11" />)}
        </section>
      ) : shown.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon={FileClock}
            title={entries.length === 0 ? 'Aucune action enregistrée' : 'Aucun résultat'}
            description={entries.length === 0 ? "Les actions de l'équipe apparaîtront ici." : 'Changez la recherche ou le filtre.'}
          />
        </section>
      ) : (
        [...days].map(([label, list]) => (
          <section key={label} className="panel overflow-hidden">
            <div className="flex items-baseline justify-between gap-3 border-b border-border/70 bg-muted/40 px-5 py-3 sm:px-6">
              <h2 className="text-base font-semibold">{label}</h2>
              <p className="shrink-0 text-sm text-muted-foreground">{plural(list.length, 'action')}</p>
            </div>
            <AuditEntries entries={list} nameOf={(id) => names.get(id)} />
          </section>
        ))
      )}
    </div>
  );
}
