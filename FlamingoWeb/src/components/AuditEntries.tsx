import { CalendarDays, History, KeyRound, Package, Receipt, UserCheck, Users, Wallet, type LucideIcon } from 'lucide-react';
import { describeAudit, type AuditKind, type AuditRecord } from '@/lib/audit-text';
import { normalizeRole, ROLE_LABEL } from '@/lib/roles';
import { cn } from '@/lib/utils';

export interface AuditEntry extends AuditRecord {
  id: string;
  action: string;
  collection: string;
  timestamp?: { toDate: () => Date } | null;
  userId: string;
  userName: string;
  /** The phones do not record it. */
  userRole?: string;
  documentId?: string | null;
  platform?: string;
}

const ICON: Record<string, LucideIcon> = {
  reservations: CalendarDays,
  inventory: Package,
  workers: Users,
  attendance: UserCheck,
  advances: Wallet,
  penalties: Wallet,
  payments: Wallet,
  daily_charges: Receipt,
  access_requests: KeyRound,
  blocked_users: KeyRound,
};

const TONE: Record<AuditKind, string> = {
  create: 'bg-success-soft text-success-ink',
  update: 'bg-info-soft text-info-ink',
  delete: 'bg-error-soft text-error-ink',
  other: 'bg-muted text-foreground/75',
};

const DEVICE: Record<string, string> = { android: 'téléphone Android', ios: 'iPhone' };

const time = (entry: AuditEntry) =>
  entry.timestamp?.toDate().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) ?? '';

/** Who did what, one line per action. */
export function AuditEntries({ entries, nameOf }: { entries: AuditEntry[]; nameOf?: (workerId: string) => string | undefined }) {
  return (
    <ul className="divide-y divide-border/70">
      {entries.map((entry) => {
        const { kind, label, details } = describeAudit(entry, nameOf);
        const Icon = ICON[entry.collection] ?? History;
        const role = normalizeRole(entry.userRole);
        const author = [entry.userName, role && role !== 'none' && ROLE_LABEL[role], DEVICE[entry.platform ?? '']].filter(Boolean).join(' · ');
        return (
          <li key={entry.id} className="flex items-start gap-3.5 px-5 py-3.5 sm:items-center sm:px-6">
            <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', TONE[kind])} aria-hidden="true">
              <Icon className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 flex-1 sm:grid sm:grid-cols-2 sm:gap-6">
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{label}</p>
                {details && <p className="break-words text-sm text-muted-foreground">{details}</p>}
              </div>
              <p className="mt-1 text-xs text-muted-foreground sm:mt-0 sm:self-center sm:text-sm">{author}</p>
            </div>
            <time className="shrink-0 pt-0.5 text-sm tabular-nums text-muted-foreground">{time(entry)}</time>
          </li>
        );
      })}
    </ul>
  );
}
