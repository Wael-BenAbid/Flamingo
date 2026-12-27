import { useEffect, useMemo, useState } from 'react';
import { format, isToday } from 'date-fns';
import { fr } from 'date-fns/locale';
import { collection, doc, getDocs, increment, query, Timestamp, where, writeBatch } from 'firebase/firestore';
import { CalendarX2, CloudOff, Search, UserCheck, UserPlus, Users, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DayStepper, MonthStepper } from '@/components/ui/date-stepper';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { confirmAction, notSaved, toast } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { EmptyState, KpiCard, PageHeader, Segmented } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { savePresence, useMonthAttendance } from '@/hooks/useMonthAttendance';
import { useMonthMovements } from '@/hooks/useMonthMovements';
import { useToday } from '@/hooks/useToday';
import { logAudit } from '@/lib/auditLogger';
import { db } from '@/lib/firebase';
import { localDay } from '@/lib/local-day';
import { normalizeKey } from '@/lib/menu';
import { dtText } from '@/lib/money';
import { PRESENCES, presenceToday, type Presence } from '@/lib/presence';
import { calculateRemainingSalary, countDaysWorked, monthlySalary, sumMovements, type SalaryMovement } from '@/lib/salaryCalculations';
import { createStaffAccount, generateTemporaryPassword } from '@/lib/staffAccounts';
import { capitalize, cn } from '@/lib/utils';
import type { Worker } from '@/types/workers';
import { USER_ROLES } from '../../shared/constants';
import { MoneyDialog, type MoneyKind } from './workers/MoneyDialog';
import { DayList, MonthGrid } from './workers/Presences';
import { AccountCreated, roleOf, WorkerDialog, type NewAccount } from './workers/WorkerDialog';
import { WorkerPanel } from './workers/WorkerPanel';

const MONEY = {
  advance: { collection: 'advances', total: 'totalAdvances', done: 'Avance enregistrée' },
  penalty: { collection: 'penalties', total: 'totalPenalties', done: 'Pénalité enregistrée' },
  payment: { collection: 'payments', total: 'totalPaid', done: 'Paiement enregistré' },
} as const;

/** Balance over every month: an earlier month left unpaid also blocks the deletion. */
async function overallRemaining(worker: Worker): Promise<number> {
  const total = async (name: string) => {
    const snapshot = await getDocs(query(collection(db, name), where('workerId', '==', worker.id)));
    return sumMovements(snapshot.docs.map((record) => record.data() as SalaryMovement));
  };
  const [months, advances, penalties, paid] = await Promise.all([
    getDocs(collection(db, 'workers', worker.id, 'attendance_months')),
    total('advances'),
    total('penalties'),
    total('payments'),
  ]);
  const daysWorked = months.docs.reduce((sum, month) => sum + countDaysWorked(month.data().days || {}), 0);
  return calculateRemainingSalary(daysWorked * (worker.dailyWage || 0), advances, penalties, paid);
}

export default function Workers() {
  const { subscribe, update, remove } = useFirestore();
  const { user, role } = useAuth();
  // The database lets only an administrator change the staff; a responsable sees their own record.
  const canManage = role === USER_ROLES.ADMIN;

  const [workers, setWorkers] = useState<Worker[] | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [date, setDate] = useState(() => new Date());
  const [chosenView, setView] = useState<'jour' | 'mois'>('jour');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [form, setForm] = useState<'new' | 'edit' | null>(null);
  const [money, setMoney] = useState<MoneyKind | null>(null);
  const [picked, setPicked] = useState<{ worker: Worker; day: Date } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [account, setAccount] = useState<NewAccount | null>(null);

  useEffect(() => subscribe<Worker>('workers', (list) => setWorkers(list), [], () => setUnreadable(true)), [subscribe]);

  const mine = useMemo(() => {
    const all = workers ?? [];
    if (canManage) return all;
    const same = (a?: string | null, b?: string | null) => !!a && a.toLowerCase() === b?.toLowerCase();
    const candidates = [
      all.filter((worker) => worker.uid === user?.uid),
      all.filter((worker) => same(worker.email, user?.email)),
      all.filter((worker) => same(worker.fullName, user?.displayName)),
    ];
    return candidates.find((list) => list.length > 0) ?? [];
  }, [workers, canManage, user?.uid, user?.email, user?.displayName]);

  const wanted = normalizeKey(search);
  const shown = mine.filter((worker) => normalizeKey(`${worker.fullName} ${worker.category}`).includes(wanted));

  const view = canManage ? chosenView : 'mois';
  const monthKey = format(date, 'yyyy-MM');
  const monthName = format(date, 'MMMM yyyy', { locale: fr });
  const { daysOf, failed: daysFailed } = useMonthAttendance(monthKey, mine);
  const movements = useMonthMovements(monthKey, canManage);

  const reading = !daysFailed && (!daysOf || movements === undefined);
  // Null until both the days and the amounts of the month are read.
  const salaryOf = (worker: Worker) =>
    daysOf && movements ? monthlySalary(daysOf(worker.id), worker.dailyWage || 0, movements(worker.id)) : null;

  const today = useToday();
  const loading = !workers;
  const present = mine.filter((worker) => ['present', 'half'].includes(presenceToday(worker, today)?.value ?? '')).length;
  const toNote = mine.filter((worker) => !presenceToday(worker, today)).length;
  const absences = daysOf && mine.reduce((sum, worker) => sum + Object.entries(daysOf(worker.id))
    .filter(([day, presence]) => presence === 'absent' && `${monthKey}-${day}` <= today).length, 0);
  const salaries = mine.map(salaryOf);
  const total = (of: 'net' | 'remaining') =>
    salaries.every((salary) => salary !== null) ? salaries.reduce((sum, salary) => sum + (salary?.[of] ?? 0), 0) : null;
  const net = total('net');
  const remaining = total('remaining');

  const opened = mine.find((worker) => worker.id === openId) ?? null;
  const openedSalary = opened && salaryOf(opened);

  const open = (worker: Worker) => {
    setOpenId(worker.id);
    setPanelOpen(true);
  };

  const note = async (worker: Worker, day: Date, presence: Presence) => {
    if (!daysOf) return;
    const dayText = localDay(day);
    try {
      await savePresence(worker, dayText, presence, daysOf(worker.id));
      void logAudit(user, role, 'presence', {
        collection: 'attendance', documentId: `${worker.id}_${dayText}`, details: { workerId: worker.id, date: dayText, status: presence },
      });
    } catch {
      notSaved();
    }
  };

  const saveMoney = async (kind: MoneyKind, worker: Worker, amount: number, reason: string) => {
    const { collection: name, total: field, done } = MONEY[kind];
    const now = new Date();
    const stamp = Timestamp.fromDate(now);
    const why = kind === 'payment' ? { method: reason } : { reason };
    const record = doc(collection(db, name));
    // Both or none: the amount, and the running total of the worker.
    const batch = writeBatch(db);
    batch.set(record, {
      workerId: worker.id, amount, date: localDay(now), month: monthKey, ...why,
      timestamp: now.getTime(), createdAt: stamp, updatedAt: stamp,
    });
    batch.update(doc(db, 'workers', worker.id), { [field]: increment(amount), updatedAt: stamp });
    await batch.commit();
    void logAudit(user, role, kind, {
      collection: name, documentId: record.id, details: { workerId: worker.id, month: monthKey, amount, ...why },
    });
    toast.success(done, `${worker.fullName} : ${dtText(amount)}`);
  };

  const createAccount = async (worker: Worker) => {
    if (!worker.email) {
      toast.warning('Adresse e-mail manquante', "Ajoutez-la d'abord dans la fiche, avec Modifier.");
      return;
    }
    try {
      const created = await createStaffAccount({
        email: worker.email, password: generateTemporaryPassword(), displayName: worker.fullName,
        role: worker.role || roleOf(worker.category), category: worker.category,
      });
      await update('workers', worker.id, { uid: created.uid, email: created.email });
      setPanelOpen(false);
      setAccount({ name: worker.fullName, email: created.email, password: created.password });
    } catch (error) {
      toast.error("Le compte n'a pas été créé", error instanceof Error ? error.message : undefined);
    }
  };

  const deleteWorker = async (worker: Worker) => {
    setPanelOpen(false);
    let left: number;
    try {
      left = await overallRemaining(worker);
    } catch {
      toast.error('Suppression annulée', "Le salaire restant n'a pas pu être vérifié.");
      return;
    }
    if (left > 0) {
      toast.warning('Suppression impossible', `Il reste ${dtText(left)} à payer à ${worker.fullName}, tous mois confondus.`);
      return;
    }
    const sure = await confirmAction({
      title: `Supprimer ${worker.fullName} ?`,
      description: 'La fiche est effacée pour toujours.',
      confirmLabel: 'Supprimer',
      destructive: true,
    });
    if (!sure) return;
    try {
      await remove('workers', worker.id);
      void logAudit(user, role, 'delete-worker', { collection: 'workers', documentId: worker.id, details: { name: worker.fullName } });
      toast.success('Fiche supprimée', worker.fullName);
    } catch {
      notSaved();
    }
  };

  return (
    <div className="stagger flex flex-col gap-6">
      <PageHeader
        beside
        icon={Users}
        title={canManage ? 'Travailleurs' : 'Ma fiche'}
        description={canManage ? "Présences, avances et salaires de l'équipe." : 'Mes présences et mes montants.'}
        actions={canManage && (
          <Button size="lg" className="text-sm max-sm:w-12 max-sm:px-0 sm:px-5" aria-label="Ajouter un travailleur" onClick={() => setForm('new')}>
            <UserPlus aria-hidden="true" /><span className="max-sm:hidden">Ajouter un travailleur</span>
          </Button>
        )}
      />

      {canManage && (
        // On a phone the presences come first: they are noted every day.
        <div className="grid grid-cols-2 gap-3 max-sm:order-last sm:gap-4 lg:grid-cols-4">
          <KpiCard label="Travailleurs" icon={Users} loading={loading} value={mine.length} hint="Dans l'équipe" />
          <KpiCard label="Présents aujourd'hui" icon={UserCheck} tone="success" loading={loading} value={present} hint={toNote > 0 ? `${toNote} à noter` : 'Tout est noté'} />
          <KpiCard label="Absences" icon={CalendarX2} tone={absences ? 'warning' : 'neutral'} loading={loading || (!daysOf && !daysFailed)} value={absences ?? '—'} hint={`En ${monthName}`} />
          <KpiCard label="Salaires du mois" icon={Wallet} tone="brand" unit="DT" loading={loading || reading} value={net ?? '—'} hint={remaining === null ? `En ${monthName}` : `Reste à payer : ${dtText(remaining)}`} />
        </div>
      )}

      <section className="panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <Segmented label="Vue" value={view} onChange={setView} options={[{ value: 'jour', label: 'Jour' }, { value: 'mois', label: 'Mois' }]} />
            )}
            {view === 'jour'
              ? <DayStepper date={date} onChange={setDate} className="max-sm:flex-1" />
              : <MonthStepper date={date} onChange={setDate} className="max-sm:flex-1" />}
            {!isToday(date) && <Button variant="ghost" onClick={() => setDate(new Date())}>Aujourd'hui</Button>}
          </div>
          {canManage && (
            <div className="relative w-full lg:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input type="search" className="pl-10" placeholder="Nom ou métier…" aria-label="Rechercher un travailleur" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
          )}
        </div>
        {daysFailed && <p role="alert" className="bg-warning-soft px-4 py-3 text-sm font-medium text-warning-ink sm:px-6">Les présences n'ont pas été chargées. Rechargez la page.</p>}
        {unreadable ? (
          <EmptyState icon={CloudOff} title="Équipe non chargée" description="Vérifiez la connexion, puis rechargez la page." />
        ) : loading ? (
          <div className="space-y-4 p-4 sm:p-6" aria-busy="true">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={search ? Search : Users}
            title={search ? 'Personne de ce nom' : canManage ? "L'équipe est vide" : 'Aucune fiche à votre nom'}
            description={search ? 'Changez la recherche.' : canManage ? 'Ajoutez votre premier travailleur.' : "Demandez à l'administrateur de la créer."}
          />
        ) : view === 'jour' ? (
          <DayList workers={shown} dayKey={format(date, 'dd')} daysOf={daysOf} onOpen={open} onNote={(worker, presence) => void note(worker, date, presence)} />
        ) : (
          <MonthGrid
            month={date}
            workers={shown}
            daysOf={daysOf}
            onOpen={open}
            onPick={canManage && daysOf ? (worker, day) => { setPicked({ worker, day }); setPickerOpen(true); } : undefined}
          />
        )}
      </section>

      {opened && (
        <WorkerPanel
          worker={opened}
          open={panelOpen}
          month={monthName}
          daysWorked={daysOf ? countDaysWorked(daysOf(opened.id)) : null}
          salary={openedSalary}
          canManage={canManage}
          onOpenChange={setPanelOpen}
          onMoney={setMoney}
          onEdit={() => setForm('edit')}
          onCreateAccount={() => void createAccount(opened)}
          onDelete={() => void deleteWorker(opened)}
        >
          {money && (
            <MoneyDialog
              kind={money}
              name={opened.fullName}
              month={monthName}
              remaining={openedSalary?.remaining ?? null}
              onSave={(amount, reason) => saveMoney(money, opened, amount, reason)}
              onClose={() => setMoney(null)}
            />
          )}
          {form === 'edit' && <WorkerDialog worker={opened} onCreated={setAccount} onClose={() => setForm(null)} />}
        </WorkerPanel>
      )}

      {form === 'new' && <WorkerDialog worker={null} onCreated={setAccount} onClose={() => setForm(null)} />}
      {account && <AccountCreated account={account} onClose={() => setAccount(null)} />}

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{picked?.worker.fullName}</DialogTitle>
            <DialogDescription>{picked && capitalize(format(picked.day, 'EEEE d MMMM', { locale: fr }))}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2.5">
            {PRESENCES.map((presence) => (
              <Button
                key={presence.value}
                variant="outline"
                size="lg"
                className="justify-start gap-3 px-4 text-sm"
                onClick={() => {
                  if (picked) void note(picked.worker, picked.day, presence.value);
                  setPickerOpen(false);
                }}
              >
                <span className={cn('h-3 w-3 rounded-full', presence.dot)} aria-hidden="true" />
                {presence.label}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
