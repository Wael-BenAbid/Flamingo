import * as React from 'react';
import { useState, useEffect } from 'react';
import { format, startOfToday } from 'date-fns';
import { fr } from 'date-fns/locale';
import {
  CheckCircle2,
  XCircle,
  UserMinus,
  Search,
  Clock,
  Phone,
  MapPin,
  Users,
  ChevronDown,
} from 'lucide-react';
import { useFirestore } from '../hooks/useFirestore';
import { useAuth } from '../context/AuthContext';
import { logAudit } from '../lib/auditLogger';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState, KpiCard, PageHeader, Segmented } from '@/components/ui/page';
import { confirmAction } from '@/components/ui/feedback';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { where } from 'firebase/firestore';

interface Reservation {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  adults: number;
  children: number;
  date: string;
  time: string;
  positionType: string;
  positionNumber?: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'absent';
  arrived?: boolean;
}

interface Position {
  id: string;
  type: string;
  count: number;
  display_order?: number;
}

const normalizePhoneNumber = (value: string) => value.replace(/[\s\-().]/g, '');

export default function DailyCheck() {
  const { update, subscribe } = useFirestore();
  const { role, user } = useAuth();
  const readOnly = role === 'cuisinier' || role === 'barman' || role === 'serveur';
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [search, setSearch] = useState('');

  // Confirmation dialog state
  const [confirmDialog, setConfirmDialog] = useState<{
    reservation: Reservation;
    posType: string;
    posNum: string;
  } | null>(null);

  useEffect(() => {
    const unsub = subscribe<Reservation>(
      'reservations',
      (data) => setReservations(data),
      [where('date', '==', format(startOfToday(), 'yyyy-MM-dd'))],
    );
    return () => unsub();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const unsub = subscribe<Position>(
      'positions',
      (data) =>
        setPositions(
          (data || [])
            .filter((p) => p.type?.trim())
            .sort((a, b) => {
              const orderDiff = (a.display_order ?? 99) - (b.display_order ?? 99);
              return orderDiff !== 0 ? orderDiff : a.type.localeCompare(b.type, 'fr');
            }),
        ),
    );
    return () => unsub();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openConfirmDialog = (res: Reservation) => {
    const matchedPos =
      positions.find((p) => p.type.toLowerCase() === res.positionType?.toLowerCase()) ??
      positions[0] ??
      null;
    const posType = matchedPos?.type ?? res.positionType ?? '';
    // Calculer les numéros occupés pour ce type (excluant la réservation actuelle)
    const alreadyOccupied = new Set(
      reservations
        .filter(r => r.status === 'confirmed' && r.positionType === posType && r.id !== res.id && r.positionNumber?.trim())
        .map(r => r.positionNumber!.trim()),
    );
    const total = matchedPos?.count ?? 0;
    // Auto-sélectionner le premier numéro libre
    const firstFree = Array.from({ length: total }, (_, i) => String(i + 1)).find(n => !alreadyOccupied.has(n)) ?? '1';
    setConfirmDialog({
      reservation: res,
      posType,
      posNum: firstFree,
    });
  };

  const handleConfirmArrival = async () => {
    if (!confirmDialog) return;
    await update('reservations', confirmDialog.reservation.id, {
      status: 'confirmed',
      positionType: confirmDialog.posType,
      positionNumber: confirmDialog.posNum,
    });
    logAudit(user, role, 'confirm-arrival', {
      collection: 'reservations',
      documentId: confirmDialog.reservation.id,
      details: {
        client: `${confirmDialog.reservation.firstName} ${confirmDialog.reservation.lastName}`,
        position: `${confirmDialog.posType} ${confirmDialog.posNum}`,
      },
    });
    setConfirmDialog(null);
  };

  const handleAbsent = async (id: string) => {
    await update('reservations', id, { status: 'absent' });
    logAudit(user, role, 'absent', { collection: 'reservations', documentId: id });
  };

  const handleCancel = async (id: string) => {
    await update('reservations', id, { status: 'cancelled' });
    logAudit(user, role, 'cancel-arrival', { collection: 'reservations', documentId: id });
  };

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'confirmed' | 'absent'>('all');

  const filtered = reservations.filter((r) =>
    `${r.firstName} ${r.lastName}`.toLowerCase().includes(search.toLowerCase()),
  );

  const stats = {
    total: reservations.length,
    arrived: reservations.filter((r) => r.status === 'confirmed').length,
    pending: reservations.filter((r) => r.status === 'pending').length,
    absent: reservations.filter((r) => r.status === 'absent').length,
    totalAdults: reservations.reduce((sum, r) => sum + (r.adults || 0), 0),
    totalChildren: reservations.reduce((sum, r) => sum + (r.children || 0), 0),
  };

  // All numbers for selected position type
  const selectedPosObj = positions.find((p) => p.type === confirmDialog?.posType);
  const availableNumbers = selectedPosObj
    ? Array.from({ length: selectedPosObj.count }, (_, i) => String(i + 1))
    : ['1'];

  // Occupied numbers = confirmed reservations on the same position type (excluding current)
  const occupiedNumbers = new Set(
    reservations
      .filter(
        (r) =>
          r.status === 'confirmed' &&
          r.positionType === confirmDialog?.posType &&
          r.id !== confirmDialog?.reservation.id &&
          r.positionNumber?.trim(),
      )
      .map((r) => r.positionNumber!.trim()),
  );

  const STATUS_META = {
    confirmed: { label: 'Arrivé', badge: 'bg-success-soft text-success-ink', dot: 'bg-success' },
    pending: { label: 'En attente', badge: 'bg-warning-soft text-warning-ink', dot: 'bg-warning' },
    absent: { label: 'Absent', badge: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground/60' },
    cancelled: { label: 'Annulé', badge: 'bg-error-soft text-error-ink', dot: 'bg-error' },
  } as const;

  const displayed = statusFilter === 'all' ? filtered : filtered.filter((r) => r.status === statusFilter);

  const askCancel = async (res: (typeof reservations)[number]) => {
    const ok = await confirmAction({
      title: `Annuler la réservation de ${res.firstName} ${res.lastName} ?`,
      description: 'La réservation passera au statut « Annulé ».',
      confirmLabel: 'Annuler la réservation',
      cancelLabel: 'Garder',
      destructive: true,
    });
    if (ok) await handleCancel(res.id);
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Arrivées du jour"
        description={(() => {
          const d = format(startOfToday(), 'EEEE d MMMM yyyy', { locale: fr });
          return `${d.charAt(0).toUpperCase()}${d.slice(1)} · ${stats.totalAdults} adulte${stats.totalAdults !== 1 ? 's' : ''}, ${stats.totalChildren} enfant${stats.totalChildren !== 1 ? 's' : ''} attendus`;
        })()}
      />

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <KpiCard label="Arrivés" value={stats.arrived} icon={CheckCircle2} tone="success" />
        <KpiCard label="En attente" value={stats.pending} icon={Clock} tone="warning" />
        <KpiCard label="Absents" value={stats.absent} icon={UserMinus} />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            placeholder="Rechercher un client…"
            aria-label="Rechercher un client"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Segmented
          label="Filtrer par statut"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'Toutes', count: reservations.length },
            { value: 'pending', label: 'En attente', count: stats.pending },
            { value: 'confirmed', label: 'Arrivées', count: stats.arrived },
            { value: 'absent', label: 'Absents', count: stats.absent },
          ]}
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        {displayed.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={search || statusFilter !== 'all' ? 'Aucun résultat' : 'Aucune arrivée prévue aujourd\'hui'}
            description={search || statusFilter !== 'all' ? 'Modifiez la recherche ou le filtre.' : 'Les réservations du jour apparaîtront ici.'}
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {displayed.map((res) => {
              const meta = STATUS_META[res.status];
              const missingPlace = !res.positionNumber?.trim();
              return (
                <li
                  key={res.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:px-5 md:flex-row md:items-center md:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span
                      className={cn(
                        'grid h-11 w-11 shrink-0 place-items-center rounded-full text-base font-bold',
                        res.status === 'confirmed' ? 'bg-success-soft text-success-ink' : 'bg-secondary text-foreground/70',
                      )}
                      aria-hidden
                    >
                      {res.firstName[0]}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[15px] font-semibold text-foreground">
                          {res.firstName} {res.lastName}
                        </h2>
                        <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold', meta.badge)}>
                          <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden />
                          {meta.label}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Clock className="h-3.5 w-3.5" aria-hidden /> {res.time}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5" aria-hidden />
                          {res.adults} adulte{res.adults !== 1 ? 's' : ''}
                          {res.children > 0 && `, ${res.children} enfant${res.children !== 1 ? 's' : ''}`}
                        </span>
                        <span className={cn('inline-flex items-center gap-1.5', missingPlace && res.status === 'confirmed' && 'font-medium text-error-ink')}>
                          <MapPin className="h-3.5 w-3.5" aria-hidden />
                          {res.positionNumber
                            ? `${res.positionType} n°${res.positionNumber}`
                            : `${res.positionType || 'Espace'} · place à attribuer`}
                        </span>
                        {(role === 'admin' || role === 'responsable') && res.phone && (
                          <a
                            href={`tel:${normalizePhoneNumber(res.phone)}`}
                            className="inline-flex items-center gap-1.5 font-medium text-navy underline-offset-2 hover:underline"
                          >
                            <Phone className="h-3.5 w-3.5" aria-hidden />
                            {res.phone}
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {!readOnly && (
                    <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:justify-end">
                      {res.status === 'pending' ? (
                        <>
                          <Button variant="success" onClick={() => openConfirmDialog(res)}>
                            <CheckCircle2 aria-hidden />
                            Arrivé
                          </Button>
                          <Button variant="outline" onClick={() => handleAbsent(res.id)}>
                            <UserMinus aria-hidden />
                            Absent
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => askCancel(res)}
                            className="text-error-ink hover:bg-error-soft hover:text-error-ink"
                          >
                            <XCircle aria-hidden />
                            Annuler
                          </Button>
                        </>
                      ) : (
                        <Button variant="ghost" onClick={() => update('reservations', res.id, { status: 'pending' })}>
                          Remettre en attente
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ── Confirmation dialog ── */}
      <Dialog open={confirmDialog !== null} onOpenChange={(open) => { if (!open) setConfirmDialog(null); }}>
        <DialogContent className="max-w-md" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Confirmer l'arrivée</DialogTitle>
            {confirmDialog && (
              <p className="text-sm text-muted-foreground">
                {confirmDialog.reservation.firstName} {confirmDialog.reservation.lastName}
                <span className="ml-2 font-medium text-slate-700">
                  · {confirmDialog.reservation.adults} adulte{confirmDialog.reservation.adults !== 1 ? 's' : ''}, {confirmDialog.reservation.children} enfant{confirmDialog.reservation.children !== 1 ? 's' : ''}
                </span>
              </p>
            )}
          </DialogHeader>

          {confirmDialog && (
            <div className="space-y-4 py-2">
              {/* Position type */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">
                  Espace
                </label>
                {positions.length === 0 ? (
                  <p className="text-sm text-amber-600">
                    Aucune position configurée — configurez-les dans Menus &amp; Tables.
                  </p>
                ) : (
                  <div className="relative">
                    <select
                      className="w-full appearance-none h-10 rounded-lg border border-input bg-card px-3 pr-8 text-sm outline-none focus:border-navy/40 focus:ring-2 focus:ring-navy/15"
                      value={confirmDialog.posType}
                      onChange={(e) => {
                        const newType = e.target.value;
                        const newPos = positions.find((p) => p.type === newType);
                        const newCount = newPos?.count ?? 0;
                        const newOccupied = new Set(
                          reservations
                            .filter(r => r.status === 'confirmed' && r.positionType === newType && r.id !== confirmDialog?.reservation.id && r.positionNumber?.trim())
                            .map(r => r.positionNumber!.trim())
                        );
                        const firstFree = Array.from({ length: newCount }, (_, i) => String(i + 1)).find(n => !newOccupied.has(n)) ?? '1';
                        setConfirmDialog((prev) =>
                          prev ? { ...prev, posType: newType, posNum: firstFree } : null
                        );
                      }}
                    >
                      {positions.map((p) => (
                        <option key={p.id} value={p.type}>
                          {p.type} ({p.count} place{p.count !== 1 ? 's' : ''})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  </div>
                )}
              </div>

              {/* Position number — grille visuelle, occupées en noir */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">
                  Numéro de place
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {availableNumbers.map((n) => {
                    const isOccupied = occupiedNumbers.has(n);
                    const isSelected = confirmDialog.posNum === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        disabled={isOccupied}
                        onClick={() =>
                          !isOccupied &&
                          setConfirmDialog((prev) => prev ? { ...prev, posNum: n } : null)
                        }
                        className={cn(
                          'h-10 rounded-lg text-sm font-bold border transition-all',
                          isOccupied
                            ? 'cursor-not-allowed border-dashed border-border bg-muted text-muted-foreground line-through'
                            : isSelected
                            ? 'bg-navy text-white border-navy shadow-sm'
                            : 'bg-white text-slate-700 border-input hover:border-navy/30 hover:bg-navy-soft/60',
                        )}
                        title={isOccupied ? 'Position déjà occupée' : `N° ${n}`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
                {occupiedNumbers.size > 0 && (
                  <p className="text-xs text-slate-400 mt-1">
                    Les places barrées sont déjà occupées.
                  </p>
                )}
              </div>

              {/* Summary badge */}
              <div className="rounded-lg bg-success-soft px-4 py-3">
                <p className="text-sm font-semibold text-success-ink">
                  {confirmDialog.posType} — N°{confirmDialog.posNum}
                </p>
                <p className="text-xs text-success-ink/80 mt-0.5">
                  {confirmDialog.reservation.adults} adulte
                  {confirmDialog.reservation.adults !== 1 ? 's' : ''} ·{' '}
                  {confirmDialog.reservation.children} enfant
                  {confirmDialog.reservation.children !== 1 ? 's' : ''}
                </p>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDialog(null)}>
              Annuler
            </Button>
            <Button
              variant="success"
              onClick={handleConfirmArrival}
              disabled={
                !confirmDialog?.posType ||
                positions.length === 0 ||
                occupiedNumbers.has(confirmDialog?.posNum ?? '') ||
                availableNumbers.every(n => occupiedNumbers.has(n))
              }
            >
              <CheckCircle2 className="w-4 h-4 mr-1" />
              Confirmer l'arrivée
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
