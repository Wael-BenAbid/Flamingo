/**
 * Reservation card: name, time, party and place at a glance; status,
 * edit and delete (with confirmation) in the expandable panel.
 */

import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import {
  Check,
  ChevronDown,
  Clock,
  Hourglass,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Trash2,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Reservation, ReservationPosition } from '@/hooks/useReservations';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/feedback';

// ── Status config ──────────────────────────────────────────────────────
const STATUS_CONFIG: Record<Reservation['status'], {
  label: string;
  icon:  typeof Check;
  badge: string;
}> = {
  confirmed: { label: 'Confirmé',   icon: Check,     badge: 'bg-success-soft text-success-ink' },
  pending:   { label: 'En attente', icon: Hourglass, badge: 'bg-warning-soft text-warning-ink' },
  cancelled: { label: 'Annulé',     icon: X,         badge: 'bg-error-soft text-error-ink' },
  absent:    { label: 'Absent',     icon: UserX,     badge: 'bg-muted text-muted-foreground' },
};

// ── Props ──────────────────────────────────────────────────────────────
interface GlassReservationCardProps {
  res:          Reservation;
  date:         string;
  positions?:   ReservationPosition[];
  onStatusChange: (id: string, status: Reservation['status']) => void;
  onEdit:       (res: Reservation) => void;
  onDelete:     (id: string) => void;
  isPast?:      boolean;
}

// ── Component ──────────────────────────────────────────────────────────
export function GlassReservationCard({
  res,
  date,
  positions = [],
  onStatusChange,
  onEdit,
  onDelete,
  isPast = false,
}: GlassReservationCardProps) {
  const computedPrice = (() => {
    if (typeof res.totalPrice === 'number' && res.totalPrice > 0) return res.totalPrice;
    const pos = positions.find((p) => p.type.trim().toLowerCase() === (res.positionType || '').trim().toLowerCase());
    const ap = pos?.price ?? 0;
    const cp = pos?.childPrice ?? Math.round(ap * 0.5);
    return ap > 0 ? res.adults * ap + res.children * cp : null;
  })();
  const [expanded, setExpanded] = useState(false);
  const reduceMotion = useReducedMotion();
  const status = STATUS_CONFIG[res.status];
  const StatusIcon = status.icon;
  const missingPlace = !res.positionNumber?.trim();
  const fullName = `${res.firstName} ${res.lastName}`.trim();

  const handleDelete = async () => {
    const ok = await confirmAction({
      title: `Supprimer la réservation de ${fullName} ?`,
      description: 'Cette action est définitive.',
      confirmLabel: 'Supprimer',
      destructive: true,
    });
    if (ok) onDelete(res.id);
  };

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border bg-card transition-[border-color,box-shadow] duration-200',
        expanded ? 'border-foreground/20 shadow-level-2' : 'border-border hover:border-foreground/20 hover:shadow-level-1',
        isPast && 'opacity-75',
      )}
    >
      {/* ── Header ─────────────────────────────────────────────── */}
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left outline-none focus-visible:bg-secondary/60"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-foreground">{fullName}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="h-3.5 w-3.5" aria-hidden />
              {res.time}
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Phone className="h-3.5 w-3.5" aria-hidden />
              {res.phone}
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs font-medium">
            <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-foreground/80">
              <Users className="h-3.5 w-3.5" aria-hidden />
              {res.adults} adulte{res.adults > 1 ? 's' : ''}
              {res.children > 0 && ` · ${res.children} enfant${res.children > 1 ? 's' : ''}`}
            </span>
            {res.positionType && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1',
                  missingPlace ? 'bg-error-soft text-error-ink' : 'bg-navy-soft text-navy',
                )}
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden />
                {res.positionType}
                {res.positionNumber ? ` n°${res.positionNumber}` : ' · place à attribuer'}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className={cn('inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold', status.badge)}>
            <StatusIcon className="h-3.5 w-3.5" aria-hidden />
            {status.label}
          </span>
          <ChevronDown
            className={cn('h-4 w-4 text-muted-foreground transition-transform duration-200', expanded && 'rotate-180')}
            aria-hidden
          />
        </div>
      </button>

      {/* ── Expandable details panel ───────────────────────────── */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduceMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <div className="space-y-4 border-t border-border/70 bg-secondary/40 px-4 py-4">
              <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <DetailRow label="Date" value={format(new Date(`${date}T00:00:00`), 'd MMMM yyyy', { locale: fr })} />
                <DetailRow
                  label="Place"
                  value={`${res.positionType}${res.positionNumber ? ` n°${res.positionNumber}` : ' (à attribuer)'}`}
                />
                {computedPrice != null && computedPrice > 0 && (
                  <DetailRow label="Montant" value={`${computedPrice.toFixed(2)} DT`} />
                )}
              </dl>

              {res.notes && (
                <div className="rounded-lg border border-border bg-card p-3 text-sm">
                  <p className="mb-1 flex items-center gap-1.5 font-medium text-muted-foreground">
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden />
                    Notes
                  </p>
                  <p className="text-foreground">{res.notes}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={res.status}
                  onValueChange={(val) => onStatusChange(res.id, val as Reservation['status'])}
                >
                  <SelectTrigger className="h-10 min-w-[150px] flex-1" aria-label="Changer le statut">
                    <span className="inline-flex items-center gap-1.5">
                      <StatusIcon className="h-4 w-4" aria-hidden />
                      {status.label}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="confirmed">Confirmé</SelectItem>
                    <SelectItem value="pending">En attente</SelectItem>
                    <SelectItem value="cancelled">Annulé</SelectItem>
                    <SelectItem value="absent">Absent</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" onClick={() => onEdit(res)}>
                  <Pencil aria-hidden />
                  Modifier
                </Button>
                <Button
                  variant="ghost"
                  onClick={handleDelete}
                  className="text-error-ink hover:bg-error-soft hover:text-error-ink"
                  aria-label={`Supprimer la réservation de ${fullName}`}
                >
                  <Trash2 aria-hidden />
                  <span className="max-sm:sr-only">Supprimer</span>
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Detail row sub-component ───────────────────────────────────────────
function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium text-foreground">{value}</dd>
    </div>
  );
}

// ── Date section header ────────────────────────────────────────────────
export function ReservationDateHeader({
  date,
  count,
  isPast = false,
}: {
  date:   string;
  count:  number;
  isPast?: boolean;
}) {
  const label = format(new Date(date), 'EEEE d MMMM yyyy', { locale: fr });
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
      <h2 className={cn('text-base font-semibold', isPast ? 'text-muted-foreground' : 'text-foreground')}>
        {label.charAt(0).toUpperCase() + label.slice(1)}
      </h2>
      <p className="shrink-0 text-sm text-muted-foreground tabular-nums">
        {count} réservation{count > 1 ? 's' : ''}
      </p>
    </div>
  );
}

// ── Stagger grid wrapper ───────────────────────────────────────────────
export function ReservationCardGrid({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3"
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show:   { transition: { staggerChildren: 0.03 } },
      }}
    >
      {children}
    </motion.div>
  );
}

export const cardEntrance = {
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1, y: 0,
    transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const },
  },
};
