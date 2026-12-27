import type { ReactNode } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { AlertTriangle, Banknote, Coins, KeyRound, Pencil, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Initials } from '@/components/ui/user-avatar';
import { dtText } from '@/lib/money';
import type { monthlySalary } from '@/lib/salaryCalculations';
import type { Worker } from '@/types/workers';
import type { MoneyKind } from './MoneyDialog';

const UNKNOWN = '—';

function Line({ label, value, less }: { label: string; value: number | null; less?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value === null ? UNKNOWN : `${less && value > 0 ? '− ' : ''}${dtText(value)}`}</dd>
    </div>
  );
}

const Figure = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="px-3 py-4 text-center">
    <dd className="font-heading text-xl font-bold tabular-nums">{children}</dd>
    <dt className="mt-0.5 text-xs text-muted-foreground">{label}</dt>
  </div>
);

/** Record of a worker: days, money of the month, and what can be done. */
export function WorkerPanel({ worker, open, month, daysWorked, salary, canManage, onOpenChange, onMoney, onEdit, onCreateAccount, onDelete, children }: {
  worker: Worker;
  open: boolean;
  /** "décembre 2026" */
  month: string;
  /** Null while the month is being read. */
  daysWorked: number | null;
  /** Null while it is being read, and for those who may not read the dated amounts. */
  salary: ReturnType<typeof monthlySalary> | null;
  canManage: boolean;
  onOpenChange: (open: boolean) => void;
  onMoney: (kind: MoneyKind) => void;
  onEdit: () => void;
  onCreateAccount: () => void;
  onDelete: () => void;
  /** Windows opened from the panel: inside it, so that closing them does not close it. */
  children?: ReactNode;
}) {
  // Without the dated amounts, the totals kept in the record are all there is: they are not those of the month.
  const total = canManage ? '' : ' (depuis le début)';
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent showCloseButton={false} className="gap-0 overflow-y-auto text-base data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <div className="relative bg-primary-gradient px-6 pb-6 pt-[calc(1.5rem+env(safe-area-inset-top))] text-white">
          <SheetClose render={<Button variant="ghost" size="icon" className="absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))] text-white hover:bg-white/20 hover:text-white" aria-label="Fermer" />}>
            <X aria-hidden="true" />
          </SheetClose>
          <Initials name={worker.fullName} className="h-16 w-16 bg-black/20 text-xl text-white" />
          <SheetTitle className="mt-3 text-2xl font-bold text-white">{worker.fullName}</SheetTitle>
          <SheetDescription className="text-white">
            {worker.category}{worker.startDate && `, depuis le ${format(new Date(`${worker.startDate}T12:00:00`), 'd MMMM yyyy', { locale: fr })}`}
          </SheetDescription>
        </div>

        <dl className="grid grid-cols-3 divide-x divide-border/70 border-b border-border/70 [&>div]:flex [&>div]:flex-col">
          <Figure label="par jour">{dtText(worker.dailyWage || 0)}</Figure>
          <Figure label="jours travaillés">{daysWorked === null ? UNKNOWN : daysWorked.toLocaleString('fr-FR')}</Figure>
          <Figure label="gagnés">{daysWorked === null ? UNKNOWN : dtText(daysWorked * (worker.dailyWage || 0))}</Figure>
        </dl>

        <div className="space-y-6 p-6">
          <section>
            <h3 className="text-base font-semibold">Argent, {month}</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <Line label={`Avances${total}`} less value={canManage ? salary?.advances ?? null : worker.totalAdvances || 0} />
              <Line label={`Pénalités${total}`} less value={canManage ? salary?.penalties ?? null : worker.totalPenalties || 0} />
              <Line label={`Déjà payé${total}`} less value={canManage ? salary?.paid ?? null : worker.totalPaid || 0} />
            </dl>
            {canManage && (
              <div className="mt-4 rounded-2xl bg-primary-soft px-4 py-4 text-primary-ink">
                <p className="text-sm font-semibold">Reste à payer</p>
                <p className="font-heading text-[34px] font-bold leading-tight tabular-nums">{salary ? dtText(salary.remaining) : UNKNOWN}</p>
              </div>
            )}
            {salary && salary.overpaid > 0 && (
              <p className="mt-3 flex gap-2.5 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-ink">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {dtText(salary.overpaid)} versés en trop ce mois-ci. Ils ne sont pas retirés du mois suivant.
              </p>
            )}
          </section>

          {canManage && (
            <section className="space-y-2.5">
              <Button size="lg" className="w-full" onClick={() => onMoney('payment')}><Banknote aria-hidden="true" />Payer le salaire</Button>
              <div className="grid grid-cols-2 gap-2.5">
                <Button variant="tertiary" size="lg" className="px-3 text-sm" onClick={() => onMoney('advance')}><Coins aria-hidden="true" />Avance</Button>
                <Button variant="tertiary" size="lg" className="px-3 text-sm" onClick={() => onMoney('penalty')}><AlertTriangle aria-hidden="true" />Pénalité</Button>
              </div>
              <div className="flex flex-wrap gap-2.5 border-t border-border/70 pt-4 [&>button]:flex-1">
                <Button variant="outline" onClick={onEdit}><Pencil aria-hidden="true" />Modifier</Button>
                {!worker.uid && <Button variant="outline" onClick={onCreateAccount}><KeyRound aria-hidden="true" />Créer un compte</Button>}
                <Button variant="ghost" className="text-error-ink hover:bg-error-soft hover:text-error-ink" onClick={onDelete}><Trash2 aria-hidden="true" />Supprimer</Button>
              </div>
            </section>
          )}
        </div>
        {children}
      </SheetContent>
    </Sheet>
  );
}
