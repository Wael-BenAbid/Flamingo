import { useState } from 'react';
import { collection, doc, serverTimestamp, Timestamp, writeBatch } from 'firebase/firestore';
import { Banknote, CheckCircle2, Pencil, Receipt, ShoppingBasket, TrendingDown, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { confirmAction, notSaved, toast } from '@/components/ui/feedback';
import { EmptyState, KpiCard, Panel } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { logAudit } from '@/lib/auditLogger';
import { db } from '@/lib/firebase';
import { difference, paidTotal, quantityText, shoppingBySection, type Purchase } from '@/lib/ingredients';
import { startOf } from '@/lib/local-day';
import { dtText } from '@/lib/money';
import { cn, plural } from '@/lib/utils';
import { USER_ROLES } from '../../../shared/constants';
import type { Pantry } from './usePantry';

const dayText = (day: string, options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  startOf(day).toLocaleDateString('fr-FR', options);
const short = (day: string) => dayText(day, { day: 'numeric', month: 'short' });
const span = (from: string, to: string) => (from === to ? short(from) : `${short(from)} – ${short(to)}`);
const dt = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** The shopping of every morning, and the account the administrator pays every week or two. */
export function Purchases({ pantry, onEdit }: { pantry: Pantry; onEdit: (purchase: Purchase) => void }) {
  const { role, user } = useAuth();
  const [paying, setPaying] = useState(false);
  const { unpaid, week, payments } = pantry;
  const due = paidTotal(unpaid);
  const gap = Math.round(week.reduce((sum, p) => sum + difference(p), 0) * 1000) / 1000;
  const days = unpaid.map((p) => p.date).sort();
  // A purchase still on its way to the server has no date there yet: it cannot be part of a payment.
  const pending = unpaid.some((p) => !p.createdAt);

  const pay = async () => {
    const amount = dtText(due);
    const sure = await confirmAction({
      title: `Marquer ${amount} comme payés ?`,
      description: `${plural(unpaid.length, 'achat')}, ${span(days[0], days[days.length - 1])}. Le compteur repart à zéro et ces achats ne pourront plus être modifiés.`,
      confirmLabel: `Oui, ${amount} payés`,
    });
    if (!sure) return;
    setPaying(true);
    try {
      // Only what is on the screen: a purchase added meanwhile waits for the next payment.
      const through = unpaid.reduce<Timestamp>((last, p) => (p.createdAt && p.createdAt.toMillis() >= last.toMillis() ? p.createdAt : last), Timestamp.fromMillis(0));
      const payment = doc(collection(db, 'purchase_payments'));
      const batch = writeBatch(db);
      batch.set(payment, {
        amount: due, purchases: unpaid.length, from: days[0], to: days[days.length - 1], through,
        paidBy: user?.displayName || user?.email || 'Inconnu', paidByUid: user?.uid ?? '', createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'settings', 'purchases'), { paidThrough: through, updatedAt: serverTimestamp() });
      await batch.commit();
      void logAudit(user, role, 'pay-purchases', { collection: 'purchases', documentId: payment.id, details: { amount: due, count: plural(unpaid.length, 'achat') } });
      toast.success('Paiement noté', amount);
    } catch {
      notSaved();
    } finally {
      setPaying(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <KpiCard
          className="max-sm:col-span-2"
          label="À payer"
          value={due}
          format={dt}
          unit="DT"
          icon={Banknote}
          tone={due > 0 ? 'warning' : 'success'}
          loading={pantry.loading}
          hint={unpaid.length > 0 ? `${plural(unpaid.length, 'achat')}, ${span(days[0], days[days.length - 1])}` : 'Tout est payé'}
        />
        <KpiCard label="Achats sur 7 jours" value={paidTotal(week)} format={dt} unit="DT" icon={ShoppingBasket} loading={pantry.loading} />
        <KpiCard label="Écart avec le prévu, 7 jours" value={gap} format={(n) => `${n > 0 ? '+' : ''}${dt(n)}`} unit="DT" icon={gap > 0 ? TrendingUp : TrendingDown} tone={gap > 0 ? 'warning' : 'success'} loading={pantry.loading} />
      </div>

      <Panel
        title="Achats"
        description={role === USER_ROLES.ADMIN ? 'Payez quand vous voulez : tous les 7 ou 14 jours.' : "L'administrateur note le paiement."}
        actions={role === USER_ROLES.ADMIN && unpaid.length > 0 && (
          <Button disabled={paying || pending} onClick={() => void pay()}><Banknote aria-hidden="true" />{`Payer ${dtText(due)}`}</Button>
        )}
        bodyClassName={pantry.purchases?.length && !pantry.loading ? 'p-0 sm:p-0' : undefined}
      >
        {pantry.loading ? (
          <div className="space-y-3" aria-busy="true">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : !pantry.purchases?.length ? (
          <EmptyState compact icon={Receipt} title="Aucun achat" description="Le matin, notez les quantités et le total payé." />
        ) : (
          <ul className="divide-y divide-border/70" aria-label="Achats">
            {pantry.purchases.map((purchase) => {
              const paid = pantry.isPaid(purchase);
              const more = difference(purchase);
              return (
                <li key={purchase.id} className="flex items-start gap-3 px-5 py-4 sm:px-6">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-heading text-base font-semibold text-foreground first-letter:uppercase">{dayText(purchase.date)}</h3>
                    <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                      {shoppingBySection([purchase]).map(({ id, name, items, paid: amount }) => (
                        <li key={id}><span className="font-semibold text-foreground">{`${name}, ${dtText(amount)}`}</span>{` : ${items.map((l) => `${l.name} ${quantityText(l.quantity, l.unit)}`).join(', ')}`}</li>
                      ))}
                    </ul>
                    {purchase.note && <p className="text-sm italic text-muted-foreground">{purchase.note}</p>}
                    <p className="mt-0.5 text-xs text-muted-foreground">{purchase.addedBy}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-heading text-lg font-bold tabular-nums text-foreground">{dtText(purchase.paid)}</p>
                    <p className={cn('text-xs font-semibold', more > 0 ? 'text-warning-ink' : 'text-success-ink')}>
                      {more === 0 ? 'Comme prévu' : `${more > 0 ? '+' : '−'}${dtText(Math.abs(more))}`}
                    </p>
                    {paid && <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-success-ink"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Payé</p>}
                  </div>
                  {!paid && <Button variant="ghost" size="icon" className="-mr-2" aria-label={`Modifier l'achat du ${dayText(purchase.date)}`} onClick={() => onEdit(purchase)}><Pencil aria-hidden="true" /></Button>}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {payments.length > 0 && (
        <Panel title="Derniers paiements" bodyClassName="p-0 sm:p-0">
          <ul className="divide-y divide-border/70" aria-label="Paiements">
            {payments.map((payment) => (
              <li key={payment.id} className="flex items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{span(payment.from, payment.to)}</p>
                  <p className="text-xs text-muted-foreground">
                    {plural(payment.purchases, 'achat')}{payment.createdAt && `, payé le ${payment.createdAt.toDate().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}
                  </p>
                </div>
                <p className="font-heading text-lg font-bold tabular-nums text-foreground">{dtText(payment.amount)}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
