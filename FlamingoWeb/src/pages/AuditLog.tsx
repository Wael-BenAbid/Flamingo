import * as React from 'react';
import { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { FileClock, Lock, Search } from 'lucide-react';
import { cn } from '../lib/utils';
import { Input } from '@/components/ui/input';
import { EmptyState, KpiCard, PageHeader, Segmented } from '@/components/ui/page';

interface AuditEntry {
  id: string;
  timestamp?: { toDate: () => Date } | null;
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  collection: string;
  documentId?: string | null;
  details?: Record<string, unknown> | null;
  platform?: string;
}

type ActionKind = 'create' | 'update' | 'delete' | 'other';

const KIND_STYLE: Record<ActionKind, string> = {
  create: 'bg-success-soft text-success-ink',
  update: 'bg-navy-soft text-navy',
  delete: 'bg-error-soft text-error-ink',
  other: 'bg-muted text-foreground/75',
};

const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrateur',
  responsable: 'Responsable',
  cuisinier: 'Cuisine',
  barman: 'Bar',
  serveur: 'Service',
};

function actionKind(action: string): ActionKind {
  const a = action?.toLowerCase() ?? '';
  if (a.startsWith('create') || a.startsWith('add')) return 'create';
  if (a.startsWith('update') || a.startsWith('edit')) return 'update';
  if (a.startsWith('delete') || a.startsWith('remove')) return 'delete';
  return 'other';
}

function formatTs(ts: AuditEntry['timestamp']): string {
  if (!ts) return '—';
  try {
    return ts.toDate().toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function formatDetails(details: AuditEntry['details']): string {
  if (!details) return '—';
  return Object.entries(details)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${k} : ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' · ');
}

export default function AuditLog() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<ActionKind | 'all'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'audit_logs'),
      orderBy('timestamp', 'desc'),
      limit(300),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setEntries(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditEntry, 'id'>) })));
        setLoadError(null);
        setIsLoading(false);
      },
      (err) => {
        setLoadError((err as { code?: string })?.code ?? 'unknown');
        setIsLoading(false);
      },
    );
    return unsub;
  }, []);

  const counts = useMemo(() => {
    const c = { create: 0, update: 0, delete: 0, other: 0 };
    for (const e of entries) c[actionKind(e.action)]++;
    return c;
  }, [entries]);

  const filtered = entries.filter((e) => {
    if (kind !== 'all' && actionKind(e.action) !== kind) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      e.userName?.toLowerCase().includes(q) ||
      e.action?.toLowerCase().includes(q) ||
      e.collection?.toLowerCase().includes(q) ||
      e.documentId?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Journal d'activité"
        description="Qui a modifié quoi, et quand. Les 300 dernières actions."
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard label="Actions" value={loadError ? '—' : entries.length} loading={isLoading} />
        <KpiCard label="Créations" value={loadError ? '—' : counts.create} tone="success" loading={isLoading} />
        <KpiCard label="Modifications" value={loadError ? '—' : counts.update} loading={isLoading} />
        <KpiCard label="Suppressions" value={loadError ? '—' : counts.delete} tone="danger" loading={isLoading} />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            className="pl-9"
            placeholder="Utilisateur, action, collection…"
            aria-label="Rechercher dans le journal"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Segmented
          label="Type d'action"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: 'Tout' },
            { value: 'create', label: 'Créations' },
            { value: 'update', label: 'Modifications' },
            { value: 'delete', label: 'Suppressions' },
            { value: 'other', label: 'Autres' },
          ]}
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        {isLoading ? (
          <div className="space-y-px" aria-busy="true" aria-label="Chargement du journal">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-14 animate-pulse bg-muted/50" />
            ))}
          </div>
        ) : loadError ? (
          <EmptyState
            icon={Lock}
            title="Le journal n'a pas pu être chargé"
            description={
              loadError === 'permission-denied'
                ? "Votre compte n'a pas l'autorisation de lire le journal. Un administrateur doit autoriser la lecture de la collection audit_logs dans les règles Firestore."
                : 'Vérifiez la connexion, puis rechargez la page.'
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileClock}
            title={entries.length === 0 ? 'Aucune action enregistrée' : 'Aucun résultat'}
            description={entries.length === 0 ? 'Les actions de l’équipe apparaîtront ici.' : 'Modifiez la recherche ou le filtre.'}
          />
        ) : (
          <>
            {/* Table from tablet up */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-secondary/70">
                  <tr className="text-xs text-muted-foreground">
                    <th scope="col" className="px-5 py-3 font-semibold">Date</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Utilisateur</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Action</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Élément</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Détails</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {filtered.map((entry) => (
                    <tr key={entry.id} className="align-top transition-colors hover:bg-secondary/40">
                      <td className="whitespace-nowrap px-5 py-3 tabular-nums text-muted-foreground">{formatTs(entry.timestamp)}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">{entry.userName}</p>
                        <p className="text-xs text-muted-foreground">{ROLE_LABEL[entry.userRole] ?? entry.userRole}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold', KIND_STYLE[actionKind(entry.action)])}>
                          {entry.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {entry.collection}
                        {entry.documentId && <span className="text-muted-foreground/70"> /{entry.documentId.slice(0, 8)}…</span>}
                      </td>
                      <td className="max-w-sm px-5 py-3 text-muted-foreground">
                        <p className="line-clamp-2" title={formatDetails(entry.details)}>{formatDetails(entry.details)}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phone list */}
            <ul className="divide-y divide-border/70 md:hidden">
              {filtered.map((entry) => (
                <li key={entry.id} className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold', KIND_STYLE[actionKind(entry.action)])}>
                      {entry.action}
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">{formatTs(entry.timestamp)}</span>
                  </div>
                  <p className="text-sm font-medium text-foreground">
                    {entry.userName}
                    <span className="font-normal text-muted-foreground"> · {entry.collection}</span>
                  </p>
                  {entry.details && <p className="line-clamp-2 text-sm text-muted-foreground">{formatDetails(entry.details)}</p>}
                </li>
              ))}
            </ul>

            <p className="border-t border-border/70 px-5 py-3 text-xs text-muted-foreground">
              {filtered.length} entrée{filtered.length !== 1 ? 's' : ''} affichée{filtered.length !== 1 ? 's' : ''} sur les 300 dernières
            </p>
          </>
        )}
      </section>
    </div>
  );
}
