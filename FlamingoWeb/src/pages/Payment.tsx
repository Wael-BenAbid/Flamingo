import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { collection, doc, getDocs, query, Timestamp, where, writeBatch } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { format, startOfToday } from 'date-fns';
import { ArrowLeft, ArrowRight, CheckCircle2, CreditCard, Loader2, MapPin, Minus, Plus, Printer, RotateCcw, UserPlus, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { categoryResolver, isAvailable, sortCategories, type MenuCategory, type RawMenuItem } from '@/lib/menu';
import { cn } from '@/lib/utils';
import { useFirestore } from '../hooks/useFirestore';
import { useServiceDay } from '@/hooks/useToday';
import { startOf } from '@/lib/local-day';
import { db } from '../lib/firebase';
import {
  dtToMillimes,
  millimesToDt,
  formatMillimes2Dec,
  addMillimes,
  multiplyMillimes,
  calculateDiscountAmount,
  applyDiscount,
  unitPriceToMillimes,
  lineTotalMillimes,
  orderTotalFromLines,
  calculateEntryTotal,
  millimesEqual,
  ALLOWED_DISCOUNT_PERCENTS,
} from '@/lib/money';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DiscountChips } from '@/components/ui/discount-chips';
import { confirmAction, toast } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { EmptyState, PageHeader, Panel } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

interface PositionCategory {
  id: string;
  type: string;
  count: number;
  price: number;
  childPrice: number;
  display_order?: number;
  available?: boolean;
}

interface Reservation {
  id: string;
  firstName?: string;
  lastName?: string;
  adults?: number;
  children?: number;
  totalPrice?: number;
  total_price?: number;
  positionType?: string;
  positionNumber?: string;
  status?: string;
  paidAt?: unknown;
}

interface OrderItem {
  item_id: string;
  name: string;
  quantity: number;
  unit_price: number;
}

interface TableOrder {
  id: string;
  table_number: string;
  status?: string;
  items: OrderItem[];
  total_price: number;
  adults?: number;
  children?: number;
  clientName?: string;
  server_name?: string;
  source?: string;
  created_at?: import('firebase/firestore').Timestamp | null;
  paidAt?: unknown;
  customAdultPrice?: number;
  customChildPrice?: number;
  discountPercent?: number;
  remarque?: string;
  grandTotal?: number;
}

// 0 % n'est pas proposé comme puce : re-cliquer sur la remise active l'annule.
const DISCOUNT_OPTIONS: number[] = ALLOWED_DISCOUNT_PERCENTS.filter((p) => p > 0);

/** Valeur DT positive ou nulle (données Firestore non fiables). */
const norm = (v: unknown) => Math.max(0, Number(v) || 0);
/** Formate un montant exprimé en MILLIMES. */
const dt = (millimes: number) => formatMillimes2Dec(millimes);
/** Formate un montant exprimé en DT. */
const dtFromDt = (amountDt: number) => formatMillimes2Dec(dtToMillimes(amountDt));

// ─── Receipt HTML generator ───────────────────────────────────────────────────

function buildReceiptHtml(params: {
  tableLabel: string;
  clientName: string;
  serverName?: string;
  adults: number;
  children: number;
  adultUnitPrice: number;
  childUnitPrice: number;
  reservationTotal: number;
  orderItems: OrderItem[];
  orderTotal: number;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  finalTotal: number;
  remarque: string;
  dateStr: string;
  timeStr: string;
}): string {
  const {
    tableLabel, clientName, serverName, adults, children,
    adultUnitPrice, childUnitPrice, reservationTotal,
    orderItems, orderTotal, subtotal,
    discountPercent, discountAmount, finalTotal,
    remarque, dateStr, timeStr,
  } = params;

  const SEP  = '━'.repeat(32);
  const THIN = '─'.repeat(32);

  const row = (left: string, right: string) =>
    `<div class="row"><span>${left}</span><span class="bold">${right}</span></div>`;

  const clientTicket = `
<div class="ticket">
  <div class="center bold xl">FLAMINGO</div>
  <div class="center sub">coucou beach</div>
  <div class="center copy-label">── COPIE CLIENT ──</div>
  <div class="sep">${SEP}</div>
  ${row('Date :', dateStr)}
  ${row('Heure :', timeStr)}
  ${row('Table :', `<strong>${tableLabel}</strong>`)}
  <div class="sep" style="margin:2mm 0">${SEP}</div>

  ${orderItems.length > 0 ? `
  <div class="section-title">CONSOMMATION</div>
  ${orderItems.map(item => `
    <div class="row">
      <span>${norm(item.quantity)}&times; ${item.name}</span>
      <span class="bold">${dtFromDt(norm(item.unit_price) * norm(item.quantity))}</span>
    </div>
    <div class="hint">@ ${dtFromDt(norm(item.unit_price))} / unité</div>
  `).join('')}
  <div class="sep thin">${THIN}</div>
  <div class="row"><span>Sous-total</span><span>${dtFromDt(orderTotal)}</span></div>
  ` : `<div class="center" style="opacity:.5;font-size:9px;padding:3mm 0;">Aucune consommation</div>`}

  ${discountPercent > 0 ? `
  <div class="sep thin">${THIN}</div>
  <div class="row discount">
    <span>Remise ${discountPercent}%</span>
    <span>− ${dtFromDt(discountAmount)}</span>
  </div>
  ` : ''}

  <div class="sep" style="margin:2mm 0">${SEP}</div>
  <div class="total-box">
    <div class="row total-row">
      <span>TOTAL NET</span>
      <span>${dtFromDt(finalTotal)}</span>
    </div>
  </div>
  <div class="sep" style="margin:3mm 0">${SEP}</div>
  <div class="center thanks">Merci de votre visite !</div>
  <div class="center thanks">Flamingo vous attend.</div>
  <div class="sep">${SEP}</div>
</div>`;

  const restoTicket = `
<div class="ticket" style="page-break-before:always;">
  <div class="center bold xl">FLAMINGO</div>
  <div class="center sub">coucou beach</div>
  <div class="center copy-label" style="background:#222;color:#fff;">── COPIE ÉTABLISSEMENT ──</div>
  <div class="sep">${SEP}</div>
  ${row('Date :', dateStr)}
  ${row('Heure :', timeStr)}
  ${row('Table :', `<strong>${tableLabel}</strong>`)}
  ${clientName !== '—' ? row('Client :', clientName) : ''}
  ${serverName && serverName !== '—' ? row('Serveur :', serverName) : ''}
  <div class="sep" style="margin:2mm 0">${SEP}</div>

  ${(adults > 0 || children > 0) ? `
  <div class="section-title">RÉSERVATION</div>
  ${adults > 0 ? row(`${adults} Adulte${adults > 1 ? 's' : ''} &times; ${dtFromDt(adultUnitPrice)}`, dtFromDt(adultUnitPrice * adults)) : ''}
  ${children > 0 ? row(`${children} Enfant${children > 1 ? 's' : ''} &times; ${dtFromDt(childUnitPrice)}`, dtFromDt(childUnitPrice * children)) : ''}
  <div class="sep thin">${THIN}</div>
  ` : ''}

  ${orderItems.length > 0 ? `
  <div class="section-title">CONSOMMATION</div>
  ${orderItems.map(item => `
    <div class="row">
      <span>${norm(item.quantity)}&times; ${item.name}</span>
      <span class="bold">${dtFromDt(norm(item.unit_price) * norm(item.quantity))}</span>
    </div>
    <div class="hint">@ ${dtFromDt(norm(item.unit_price))} / unité</div>
  `).join('')}
  <div class="sep thin">${THIN}</div>
  ` : ''}

  <div class="sep" style="margin:2mm 0">${SEP}</div>
  <div class="total-box">
    ${reservationTotal > 0 ? `<div class="row"><span>Réservation</span><span>${dtFromDt(reservationTotal)}</span></div>` : ''}
    ${orderTotal > 0 ? `<div class="row"><span>Consommation</span><span>${dtFromDt(orderTotal)}</span></div>` : ''}
    ${discountPercent > 0 ? `
    <div class="sep thin" style="margin:1mm 0">${THIN}</div>
    <div class="row"><span>Sous-total</span><span>${dtFromDt(subtotal)}</span></div>
    <div class="row discount"><span>Remise ${discountPercent}%</span><span>− ${dtFromDt(discountAmount)}</span></div>
    ` : ''}
    <div class="sep thin" style="margin:1mm 0">${THIN}</div>
    <div class="row total-row">
      <span>TOTAL NET</span>
      <span>${dtFromDt(finalTotal)}</span>
    </div>
  </div>

  ${remarque.trim() ? `
  <div class="sep" style="margin:2mm 0">${SEP}</div>
  <div class="section-title">REMARQUE</div>
  <div style="font-size:10px;white-space:pre-wrap;">${remarque.trim()}</div>
  ` : ''}

  <div class="sep" style="margin:3mm 0">${SEP}</div>
  <div class="center thanks">Document interne — Établissement</div>
  <div class="sep">${SEP}</div>
</div>`;

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8"/>
<title>Tickets — ${tableLabel}</title>
<style>
  @page { margin: 3mm; size: 80mm auto; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Courier New', Courier, monospace;
    font-size: 11px;
    color: #000;
    width: 74mm;
    padding: 2mm;
    line-height: 1.55;
  }
  .ticket { margin-bottom: 4mm; }
  .center  { text-align: center; }
  .bold    { font-weight: bold; }
  .xl      { font-size: 15px; letter-spacing: 1px; }
  .sub     { font-size: 9px; margin-bottom: 1mm; }
  .sep     { color: #444; margin: 1mm 0; }
  .thin    { color: #888; }
  .hint    { font-size: 9px; color: #666; padding-left: 4mm; }
  .row     { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; }
  .discount { color: #c00; }
  .section-title {
    font-weight: bold;
    font-size: 10px;
    letter-spacing: 1px;
    border-bottom: 1px solid #000;
    padding-bottom: 1mm;
    margin: 2mm 0 1mm;
  }
  .copy-label {
    font-size: 9px;
    font-weight: bold;
    letter-spacing: 2px;
    background: #eee;
    padding: 1mm 0;
    margin: 1mm 0 2mm;
  }
  .total-box {
    border: 2px solid #000;
    padding: 2mm;
    margin: 1mm 0;
  }
  .total-row {
    font-size: 14px;
    font-weight: bold;
  }
  .thanks { font-size: 9px; }
  @media print {
    body { width: 100%; }
    .ticket { page-break-inside: avoid; }
  }
</style>
</head>
<body>
${clientTicket}
${restoTicket}
<script>window.onload = () => { window.print(); setTimeout(() => window.close(), 1200); }</script>
</body>
</html>`;
}

// ─── Pieces shared by both windows ───────────────────────────────────────────

/** Title and buttons stay in place, the middle scrolls. `footer` receives what closes the window. */
function PaymentWindow({ title, description, progress, locked, onClose, footer, children }: {
  title: string;
  description: string;
  progress?: number;
  /** A payment is being saved: the window cannot be closed. */
  locked: boolean;
  onClose: () => void;
  footer: (close: () => void) => ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const close = () => { if (!locked) setOpen(false); };
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }} onOpenChangeComplete={(shown) => { if (!shown) onClose(); }}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 text-base sm:max-w-lg">
        <DialogHeader className="gap-1 border-b border-border/70 px-5 py-4 pr-14 sm:px-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
          {progress !== undefined && (
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <span className="block h-full origin-left rounded-full bg-primary-gradient transition-transform duration-500 ease-standard" style={{ transform: `scaleX(${progress})` }} />
            </span>
          )}
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        <div className="flex flex-wrap gap-2 border-t border-border/70 bg-muted/50 px-5 py-4 sm:px-6">{footer(close)}</div>
      </DialogContent>
    </Dialog>
  );
}

function PayButton({ paid, busy, onClick }: { paid: boolean; busy: boolean; onClick: () => void }) {
  return (
    <Button size="lg" variant={paid ? 'success' : 'primary'} className="flex-1 disabled:opacity-80" onClick={onClick} disabled={busy || paid}>
      {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : paid ? <CheckCircle2 aria-hidden="true" /> : <CreditCard aria-hidden="true" />}
      {paid ? 'Enregistré' : busy ? 'En cours…' : 'Payer'}
    </Button>
  );
}

function Quantity({ label, value, onChange, disabled, className }: { label: string; value: number; onChange: (delta: number) => void; disabled?: boolean; className?: string }) {
  return (
    <div className={cn('flex shrink-0 items-center rounded-xl border border-border bg-card p-0.5', className)}>
      <Button variant="ghost" size="icon" aria-label={`Moins : ${label}`} disabled={disabled || value <= 0} onClick={() => onChange(-1)}><Minus aria-hidden="true" /></Button>
      <span className="min-w-8 text-center font-heading text-lg font-bold" aria-live="polite">{value}</span>
      <Button size="icon" className="shadow-none" aria-label={`Plus : ${label}`} disabled={disabled} onClick={() => onChange(1)}><Plus aria-hidden="true" /></Button>
    </div>
  );
}

function Line({ label, value, tone }: { label: string; value: string; tone?: 'discount' | 'changed' }) {
  return (
    <p className={cn('flex justify-between gap-4 text-sm', tone && 'font-semibold', tone === 'discount' && 'text-error-ink', tone === 'changed' && 'text-warning-ink')}>
      <span className={cn('min-w-0', !tone && 'text-muted-foreground')}>{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </p>
  );
}

function TotalLine({ label, valueM }: { label: string; valueM: number }) {
  return (
    <p className="flex items-baseline justify-between gap-4 border-t border-border pt-2.5">
      <span className="font-semibold">{label}</span>
      <span className="font-heading text-2xl font-bold tabular-nums text-primary-ink">{dt(valueM)}</span>
    </p>
  );
}

/** One line of the invoice whose unit price can be changed by hand. */
function PriceLine({ label, priceM, onPrice, startPriceM, totalM, disabled }: {
  label: string;
  priceM: number;
  onPrice: (priceM: number) => void;
  /** Price of the menu: shown, with a way back, when another one was typed. */
  startPriceM?: number;
  totalM: number;
  disabled: boolean;
}) {
  const changed = startPriceM !== undefined && priceM !== startPriceM;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-border/70 pb-3 last:border-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto_6rem]">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{label}</p>
        {changed && !disabled ? (
          <button type="button" className="text-left text-xs font-semibold text-primary-ink hover:underline" onClick={() => onPrice(startPriceM)}>Remettre {dt(startPriceM)}</button>
        ) : (
          <p className="text-xs text-muted-foreground">Prix à l'unité, en DT</p>
        )}
      </div>
      <p className={cn('text-right font-semibold tabular-nums sm:order-last', changed && 'text-warning-ink')}>{dt(totalM)}</p>
      <span className="col-span-2 flex w-fit items-center rounded-xl border border-border bg-card p-0.5 sm:col-span-1">
        <Button variant="ghost" size="icon-sm" aria-label={`Baisser le prix : ${label}`} disabled={disabled || priceM <= 0} onClick={() => onPrice(Math.max(0, priceM - 500))}><Minus aria-hidden="true" /></Button>
        <input
          type="number"
          min={0}
          step="0.5"
          inputMode="decimal"
          aria-label={`Prix unitaire : ${label}`}
          value={millimesToDt(priceM)}
          onChange={(e) => onPrice(dtToMillimes(Number(e.target.value) || 0))}
          disabled={disabled}
          className={cn('h-9 w-14 bg-transparent text-center text-base font-semibold tabular-nums text-foreground outline-none [appearance:textfield] disabled:opacity-60 [&::-webkit-inner-spin-button]:appearance-none', changed && 'text-warning-ink')}
        />
        <Button variant="ghost" size="icon-sm" aria-label={`Monter le prix : ${label}`} disabled={disabled} onClick={() => onPrice(priceM + 500)}><Plus aria-hidden="true" /></Button>
      </span>
    </div>
  );
}

// ─── Walk-in dialog ──────────────────────────────────────────────────────────

const OTHER_CATEGORY = '__other__';

function WalkInDialog({
  positions,
  onClose,
}: {
  positions: PositionCategory[];
  onClose: () => void;
}) {
  // Step
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1 — client info
  const availablePositions = positions.filter((p) => p.available !== false);
  const [clientName, setClientName]   = useState('');
  const [posType, setPosType]         = useState(availablePositions[0]?.type ?? '');
  const [posNum, setPosNum]           = useState('1');
  const [adults, setAdults]           = useState(1);
  const [children, setChildren]       = useState(0);
  const [discountPercent, setDiscount] = useState(0);
  const [remarque, setRemarque]       = useState('');

  // Step 2 — menu
  const [categories, setCategories]   = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems]     = useState<RawMenuItem[]>([]);
  const [cart, setCart]               = useState<Record<string, number>>({});
  const [menuLoading, setMenuLoading] = useState(false);

  const [isPaying, setIsPaying] = useState(false);
  const [paid, setPaid]         = useState(false);

  // Derived prices (en millimes)
  const selPos              = availablePositions.find((p) => p.type === posType);
  const availableNums       = selPos ? Array.from({ length: Math.max(1, selPos.count) }, (_, i) => String(i + 1)) : ['1'];
  const adultUnitPriceM     = unitPriceToMillimes(selPos?.price ?? 0);
  const childUnitPriceM     = unitPriceToMillimes(selPos?.childPrice ?? 0);
  const reservationTotalM   = calculateEntryTotal(adults, children, adultUnitPriceM, childUnitPriceM);

  const cartLines = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([itemId, qty]) => {
      const item = menuItems.find((m) => m.id === itemId);
      return item ? { item_id: itemId, name: item.name, quantity: qty, unit_price_m: unitPriceToMillimes(item.price) } : null;
    })
    .filter(Boolean) as Array<OrderItem & { unit_price_m: number }>;

  const orderTotalM         = orderTotalFromLines(cartLines.map(l => ({ unitPriceMillimes: l.unit_price_m, quantity: l.quantity })));
  const subtotalM           = addMillimes(reservationTotalM, orderTotalM);
  const { discountAmount: discountAmountM, finalTotal: finalTotalM } = applyDiscount(subtotalM, discountPercent);
  const tableLabel          = posType && posNum ? `${posType} ${posNum}` : 'Walk-in';

  // Load menu when moving to step 2
  useEffect(() => {
    if (step !== 2 || categories.length > 0) return;
    setMenuLoading(true);
    Promise.all([
      getDocs(query(collection(db, 'menu_categories'))),
      getDocs(query(collection(db, 'menu_items'))),
    ])
      .then(([catSnap, itemSnap]) => {
        setCategories(
          catSnap.docs
            .map((d) => ({ ...(d.data() as MenuCategory), id: d.id }))
            .filter((c) => c.available !== false && c.name?.trim())
            .sort(sortCategories),
        );
        setMenuItems(
          itemSnap.docs
            .map((d) => ({ ...(d.data() as RawMenuItem), id: d.id }))
            .filter((m) => m.name?.trim() && isAvailable(m)),
        );
      })
      .finally(() => setMenuLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const handlePrint = () => {
    const now = new Date();
    const html = buildReceiptHtml({
      tableLabel,
      clientName: clientName.trim() || '—',
      serverName: '',
      adults, children, 
      adultUnitPrice: millimesToDt(adultUnitPriceM), 
      childUnitPrice: millimesToDt(childUnitPriceM), 
      reservationTotal: millimesToDt(reservationTotalM),
      orderItems: cartLines.map(l => ({ ...l, unit_price: millimesToDt(l.unit_price_m) })), 
      orderTotal: millimesToDt(orderTotalM), 
      subtotal: millimesToDt(subtotalM),
      discountPercent, discountAmount: millimesToDt(discountAmountM), 
      finalTotal: millimesToDt(finalTotalM), 
      remarque,
      dateStr: format(now, 'dd/MM/yyyy'),
      timeStr: format(now, 'HH:mm'),
    });
    const win = window.open('', '_blank', 'width=420,height=700');
    if (!win) { toast.error('Impression bloquée', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'); return; }
    win.document.write(html);
    win.document.close();
  };

  const handlePay = async () => {
    if (paid) return;
    setIsPaying(true);
    try {
      const todayStr = format(startOfToday(), 'yyyy-MM-dd');
      const now      = Timestamp.now();
      const batch    = writeBatch(db);

      // Menu item sales (prices in millimes for accuracy)
      for (const line of cartLines) {
        const unitPriceM = line.unit_price_m;
        const totalPriceM = lineTotalMillimes(unitPriceM, line.quantity);
        batch.set(doc(collection(db, 'sales')), {
          productName: line.name, productId: line.item_id,
          quantity: line.quantity, unitSellPrice: millimesToDt(unitPriceM), unitBuyPrice: 0,
          totalPrice: millimesToDt(totalPriceM), totalCost: 0,
          date: todayStr, source: 'walkin_payment', tableLabel, createdAt: now,
        });
      }
      // Entry fee — stored at UNDISCOUNTED amount; adjustment written separately
      if (reservationTotalM > 0) {
        batch.set(doc(collection(db, 'sales')), {
          productName: `Entrée (${tableLabel})`, productId: 'walkin-entry',
          quantity: 1, unitSellPrice: millimesToDt(reservationTotalM), unitBuyPrice: 0,
          totalPrice: millimesToDt(reservationTotalM), totalCost: 0,
          date: todayStr, source: 'walkin_entry', tableLabel,
          adults, children, clientName: clientName.trim() || '—', createdAt: now,
        });
      }
      // Discount adjustment record — makes bilan deduct the walk-in discount correctly
      if (discountAmountM > 0) {
        batch.set(doc(collection(db, 'sales')), {
          productName: `Remise ${discountPercent}% — ${tableLabel}`,
          productId: 'table-adjustment',
          quantity: 1, unitSellPrice: millimesToDt(-discountAmountM), unitBuyPrice: 0,
          totalPrice: millimesToDt(-discountAmountM), totalCost: 0,
          date: todayStr, source: 'table_adjustment', tableLabel, createdAt: now,
        });
      }
      // Mark table as paid (single document — atomically)
      batch.set(doc(collection(db, 'table_orders')), {
        table_number: tableLabel, server_id: '',
        server_name: clientName.trim() || 'Walk-in', status: 'paid',
        items: cartLines.map((l) => ({
          item_id: l.item_id, name: l.name,
          quantity: l.quantity, unit_price: millimesToDt(l.unit_price_m), notes: '',
        })),
        total_price: millimesToDt(finalTotalM), created_at: now, updated_at: now, paidAt: now,
        grandTotal: millimesToDt(finalTotalM), discountPercent, discountAmount: millimesToDt(discountAmountM),
        remarque: remarque.trim(), clientName: clientName.trim() || '—',
        adults, children, source: 'walkin',
      });

      await batch.commit();
      setPaid(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur inconnue';
      toast.error("Le paiement n'a pas été enregistré", `${msg}. Vérifiez la connexion puis réessayez.`);
      console.error('WalkIn handlePay error:', err);
    } finally {
      setIsPaying(false);
    }
  };

  const categoryOf = categoryResolver(categories);
  const menuGroups = [...categories, { id: OTHER_CATEGORY, name: 'Autres' }]
    .map((cat) => ({ ...cat, items: menuItems.filter((item) => (categoryOf(item) ?? OTHER_CATEGORY) === cat.id) }))
    .filter((cat) => cat.items.length > 0);
  // Articles stay in the order they were added: it is the order of the ticket.
  const changeCart = (itemId: string, delta: number) => setCart((before) => {
    const next = { ...before, [itemId]: (before[itemId] ?? 0) + delta };
    if (next[itemId] <= 0) delete next[itemId];
    return next;
  });

  return (
    <PaymentWindow
      title="Client sans réservation"
      description={`Étape ${step} sur 2 : ${step === 1 ? 'le client et sa place' : 'ce qu\'il a consommé'}`}
      progress={step / 2}
      locked={isPaying}
      onClose={onClose}
      footer={(close) => (step === 1 ? (
        <>
          <Button variant="outline" size="lg" onClick={close}>Annuler</Button>
          <Button size="lg" className="flex-1" onClick={() => setStep(2)} disabled={availablePositions.length === 0}>
            Consommation
            <ArrowRight aria-hidden="true" />
          </Button>
        </>
      ) : (
        <>
          {paid
            ? <Button variant="outline" size="lg" onClick={close}>Fermer</Button>
            : <Button variant="outline" size="icon-lg" onClick={() => setStep(1)} aria-label="Retour au client" title="Retour"><ArrowLeft aria-hidden="true" /></Button>}
          <Button variant="outline" size="lg" className="px-4 sm:flex-1" title="Imprimer ×2" onClick={handlePrint}><Printer aria-hidden="true" /><span className="max-sm:sr-only">Imprimer ×2</span></Button>
          <PayButton paid={paid} busy={isPaying} onClick={handlePay} />
        </>
      ))}
    >
      {step === 1 ? (
        <div className="space-y-5 p-5 sm:p-6">
          <div className="space-y-1.5">
            <Label htmlFor="walkin-name">Nom du client</Label>
            <Input id="walkin-name" value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Nom (optionnel)" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="walkin-zone">Espace</Label>
              <NativeSelect id="walkin-zone" value={posType} onChange={(e) => { setPosType(e.target.value); setPosNum('1'); }}>
                {availablePositions.map((p) => <option key={p.id} value={p.type}>{p.type}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="walkin-number">Numéro</Label>
              <NativeSelect id="walkin-number" value={posNum} onChange={(e) => setPosNum(e.target.value)}>
                {availableNums.map((n) => <option key={n} value={n}>N° {n}</option>)}
              </NativeSelect>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {([
              { label: 'Adultes', unitPrice: adultUnitPriceM, value: adults, set: setAdults },
              { label: 'Enfants', unitPrice: childUnitPriceM, value: children, set: setChildren },
            ] as const).map(({ label, unitPrice, value, set }) => (
              <div key={label} className="space-y-1.5">
                <p className="flex flex-wrap justify-between gap-x-2 text-sm font-medium">
                  {label}
                  {unitPrice > 0 && <span className="text-muted-foreground">{dt(unitPrice)}</span>}
                </p>
                <Quantity label={label} value={value} onChange={(delta) => set((v) => Math.max(0, v + delta))} className="w-full justify-between" />
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">Remise</p>
            <DiscountChips value={discountPercent} onChange={setDiscount} options={DISCOUNT_OPTIONS} size="md" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="walkin-note">Remarque</Label>
            <Textarea id="walkin-note" value={remarque} onChange={(e) => setRemarque(e.target.value)} placeholder="Note interne (optionnel)…" rows={2} />
          </div>

          <div className="space-y-2 rounded-2xl bg-muted p-4">
            {adults > 0 && adultUnitPriceM > 0 && <Line label={`${adults} adulte${adults > 1 ? 's' : ''} × ${dt(adultUnitPriceM)}`} value={dt(multiplyMillimes(adultUnitPriceM, adults))} />}
            {children > 0 && childUnitPriceM > 0 && <Line label={`${children} enfant${children > 1 ? 's' : ''} × ${dt(childUnitPriceM)}`} value={dt(multiplyMillimes(childUnitPriceM, children))} />}
            {discountPercent > 0 && <Line tone="discount" label={`Remise ${discountPercent}%`} value={`− ${dt(calculateDiscountAmount(reservationTotalM, discountPercent))}`} />}
            <TotalLine label="Entrée" valueM={reservationTotalM - calculateDiscountAmount(reservationTotalM, discountPercent)} />
          </div>
        </div>
      ) : (
        <>
          <div className="sticky top-0 z-10 space-y-2 border-b border-border/70 bg-popover px-5 py-4 sm:px-6">
            <Line label={`Entrée, ${adults} ad.${children > 0 ? ` ${children} enf.` : ''}`} value={dt(reservationTotalM)} />
            <Line label={`Consommation, ${cartLines.length} article${cartLines.length !== 1 ? 's' : ''}`} value={dt(orderTotalM)} />
            {discountPercent > 0 && <Line tone="discount" label={`Remise ${discountPercent}%`} value={`− ${dt(discountAmountM)}`} />}
            <TotalLine label="Total net" valueM={finalTotalM} />
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            {menuLoading ? (
              <div className="space-y-2" aria-busy="true">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[68px]" />)}</div>
            ) : menuGroups.length === 0 ? (
              <EmptyState compact icon={UtensilsCrossed} title="La carte est vide" description="Vous pouvez encaisser l'entrée directement." />
            ) : menuGroups.map((cat) => (
              <section key={cat.id}>
                <h3 className="text-base font-semibold">{cat.name}</h3>
                <ul className="mt-2.5 space-y-2">
                  {cat.items.map((item) => (
                    <li key={item.id} className={cn('flex items-center justify-between gap-3 rounded-2xl border p-2.5 pl-3.5 transition-colors', cart[item.id] ? 'border-primary bg-primary-soft/40' : 'border-border')}>
                      <div className="min-w-0">
                        <p className="font-semibold leading-snug">{item.name}</p>
                        <p className="text-sm text-muted-foreground">{norm(item.price).toLocaleString('fr-FR')} DT</p>
                      </div>
                      <Quantity label={item.name} value={cart[item.id] ?? 0} onChange={(delta) => changeCart(item.id, delta)} disabled={paid} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </PaymentWindow>
  );
}

// ─── Invoice dialog ───────────────────────────────────────────────────────────

function InvoiceDialog({
  tableLabel,
  reservation,
  order,
  positionPrices,
  onClose,
}: {
  tableLabel: string;
  reservation: Reservation | null;
  order: TableOrder | null;
  positionPrices: { price: number; childPrice: number } | null;
  onClose: () => void;
}) {
  // Compute initial order total before hooks (used to initialise per-item custom prices) — in MILLIMES
  const orderItems: OrderItem[] = order?.items || [];
  const computedOrderTotalM = orderItems.reduce(
    (sum, item) => sum + lineTotalMillimes(unitPriceToMillimes(item.unit_price), item.quantity),
    0,
  );

  const { role } = useAuth();
  const canVoidPayment = role === 'admin' || role === 'responsable';

  const [isPaying, setIsPaying]       = useState(false);
  const [isVoiding, setIsVoiding]     = useState(false);
  const [paid, setPaid]               = useState(!!reservation?.paidAt || order?.status === 'paid');
  const [remarque, setRemarque]       = useState(order?.remarque ?? '');
  const [discountPercent, setDiscountPercent] = useState(order?.discountPercent ?? 0);
  // Prix en MILLIMES (entiers) — plus de float
  const [customAdultPriceM, setCustomAdultPriceM] = useState(
    order?.customAdultPrice != null ? dtToMillimes(order.customAdultPrice) : dtToMillimes(positionPrices?.price ?? 0)
  );
  const [customChildPriceM, setCustomChildPriceM] = useState(
    order?.customChildPrice != null ? dtToMillimes(order.customChildPrice) : dtToMillimes(positionPrices?.childPrice ?? 0)
  );
  // Prix éditable PAR ARTICLE — un prix unitaire par ligne de commande (en MILLIMES)
  const [customItemPricesM, setCustomItemPricesM] = useState<number[]>(
    () => orderItems.map((i) => unitPriceToMillimes(i.unit_price)),
  );

  const isWalkIn = !reservation && order?.source === 'walkin';

  const clientName = reservation
    ? `${reservation.firstName ?? ''} ${reservation.lastName ?? ''}`.trim() || '—'
    : isWalkIn ? (order?.clientName?.trim() || '—')
    : '—';
  const adults   = reservation ? Math.max(0, Math.trunc(reservation.adults ?? 0))   : isWalkIn ? Math.max(0, Math.trunc(order?.adults ?? 0))   : 0;
  const children = reservation ? Math.max(0, Math.trunc(reservation.children ?? 0)) : isWalkIn ? Math.max(0, Math.trunc(order?.children ?? 0)) : 0;

  const adultUnitPriceM   = customAdultPriceM;
  const childUnitPriceM   = customChildPriceM;
  const reservationTotalM = calculateEntryTotal(adults, children, adultUnitPriceM, childUnitPriceM);
  const orderTotalM = orderItems.reduce(
    (sum, item, i) => sum + lineTotalMillimes(customItemPricesM[i] ?? unitPriceToMillimes(item.unit_price), item.quantity),
    0,
  );

  const subtotalM       = addMillimes(reservationTotalM, orderTotalM);
  const { discountAmount: discountAmountM, finalTotal: finalTotalM } = applyDiscount(subtotalM, discountPercent);

  const toggleDiscount = (pct: number) =>
    setDiscountPercent((prev) => (prev === pct ? 0 : pct));

  const handlePrint = () => {
    const now = new Date();
    const adjustedItemsForPrint = orderItems.map((item, i) => ({
      ...item,
      unit_price: millimesToDt(customItemPricesM[i] ?? unitPriceToMillimes(item.unit_price)),
    }));
    const html = buildReceiptHtml({
      tableLabel, clientName, adults, children,
      serverName: order?.server_name || '',
      adultUnitPrice: millimesToDt(adultUnitPriceM), childUnitPrice: millimesToDt(childUnitPriceM), reservationTotal: millimesToDt(reservationTotalM),
      orderItems: adjustedItemsForPrint, orderTotal: millimesToDt(orderTotalM), subtotal: millimesToDt(subtotalM),
      discountPercent, discountAmount: millimesToDt(discountAmountM), finalTotal: millimesToDt(finalTotalM),
      remarque,
      dateStr: format(now, 'dd/MM/yyyy'),
      timeStr: format(now, 'HH:mm'),
    });
    const win = window.open('', '_blank', 'width=420,height=700');
    if (!win) { toast.error('Impression bloquée', 'Autorisez les fenêtres pop-up pour ce site, puis réessayez.'); return; }
    win.document.write(html);
    win.document.close();
  };

  const handlePay = async () => {
    if (paid) return;
    setIsPaying(true);
    try {
      const todayStr = format(startOfToday(), 'yyyy-MM-dd');
      const now = Timestamp.now();
      const batch = writeBatch(db);

      // Sales records per item — using the ACTUAL price charged at payment time (MILLIMES)
      const adjustedItems = orderItems.map((item, i) => ({
        ...item,
        unit_price: millimesToDt(customItemPricesM[i] ?? unitPriceToMillimes(item.unit_price)),
      }));
      for (const item of adjustedItems) {
        if (Math.trunc(item.quantity) > 0) {
          const unitPriceM = unitPriceToMillimes(item.unit_price);
          const totalPriceM = lineTotalMillimes(unitPriceM, item.quantity);
          batch.set(doc(collection(db, 'sales')), {
            productName:   item.name,
            productId:     item.item_id || '',
            quantity:      Math.trunc(item.quantity),
            unitSellPrice: millimesToDt(unitPriceM),
            unitBuyPrice:  0,
            totalPrice:    millimesToDt(totalPriceM),
            totalCost:     0,
            date:          todayStr,
            source:        'table_payment',
            tableLabel,
            tableOrderId:  order?.id || '',
            createdAt:     now,
          });
        }
      }

      // Residual adjustment record — covers any gap between UI total and sold items (rounding)
      const soldTotalM = adjustedItems.reduce((s, i) => s + lineTotalMillimes(unitPriceToMillimes(i.unit_price), i.quantity), 0);
      const orderAdjustmentM = orderTotalM - soldTotalM;
      if (!millimesEqual(0, orderAdjustmentM, 1)) {
        batch.set(doc(collection(db, 'sales')), {
          productName:   `Ajustement commande — ${tableLabel}`,
          productId:     'table-adjustment',
          quantity:      1,
          unitSellPrice: millimesToDt(orderAdjustmentM),
          unitBuyPrice:  0,
          totalPrice:    millimesToDt(orderAdjustmentM),
          totalCost:     0,
          date:          todayStr,
          source:        'table_adjustment',
          tableLabel,
          tableOrderId:  order?.id || '',
          createdAt:     now,
        });
      }

      // Mark order paid — persist the adjusted item prices on the order itself
      const orderPayload = {
        status:             'paid',
        paidAt:             now,
        updated_at:         now,
        grandTotal:         millimesToDt(finalTotalM),
        discountPercent,
        discountAmount:     millimesToDt(discountAmountM),
        remarque:           remarque.trim(),
        customAdultPrice:   millimesToDt(customAdultPriceM),
        customChildPrice:   millimesToDt(customChildPriceM),
        adjustedOrderTotal: millimesToDt(orderTotalM),
        items:              adjustedItems,
        adults,
        children,
        clientName,
      };
      if (order?.id) {
        batch.update(doc(db, 'table_orders', order.id), orderPayload);
      } else {
        // Reservation-only table (no kitchen order) — create the table_orders entry now
        batch.set(doc(collection(db, 'table_orders')), {
          ...orderPayload,
          table_number: tableLabel,
          server_id:   '',
          server_name: '',
          total_price: millimesToDt(finalTotalM),
          created_at:  now,
          source:      'reservation_payment',
        });
      }

      // Mark reservation paid
      if (reservation?.id) {
        batch.update(doc(db, 'reservations', reservation.id), {
          paidAt:     now,
          grandTotal: millimesToDt(finalTotalM),
        });
      }

      // Commit everything atomically — all succeed or all fail
      await batch.commit();
      setPaid(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur inconnue';
      toast.error("Le paiement n'a pas été enregistré", `${msg}. Vérifiez la connexion puis réessayez.`);
      console.error('handlePay error:', err);
    } finally {
      setIsPaying(false);
    }
  };

  // Annulation de paiement (admin / responsable uniquement)
  const handleVoidPayment = async () => {
    if (!(await confirmAction({ title: 'Annuler ce paiement ?', description: 'La table repassera en statut « Prêt » et le paiement sera retiré du bilan.', confirmLabel: 'Oui, annuler', cancelLabel: 'Garder', destructive: true }))) return;
    setIsVoiding(true);
    try {
      const now = Timestamp.now();
      const voidBatch = writeBatch(db);
      if (order?.id) {
        voidBatch.update(doc(db, 'table_orders', order.id), {
          status: 'ready', paidAt: null, voidedAt: now, updated_at: now,
        });
      }
      if (reservation?.id) {
        voidBatch.update(doc(db, 'reservations', reservation.id), {
          paidAt: null, grandTotal: null,
        });
      }
      await voidBatch.commit();
      setPaid(false);
    } catch (err) {
      toast.error("Le paiement n'a pas été annulé", 'Vérifiez la connexion puis réessayez.');
      console.error(err);
    } finally {
      setIsVoiding(false);
    }
  };

  return (
    <PaymentWindow
      title={`Facture ${tableLabel}`}
      description={paid ? 'Cette table est payée.' : 'Vérifiez les prix, puis encaissez.'}
      locked={isPaying || isVoiding}
      onClose={onClose}
      footer={() => (
        <>
          {/* Le bilan retire le paiement annulé : administrateur ou responsable seulement. */}
          {paid && canVoidPayment && (
            <Button variant="ghost" size="lg" className="w-full text-error-ink hover:bg-error-soft hover:text-error-ink" onClick={handleVoidPayment} disabled={isVoiding}>
              {isVoiding ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}
              Annuler le paiement
            </Button>
          )}
          <Button variant="outline" size="lg" className="flex-1" onClick={handlePrint}><Printer aria-hidden="true" />Imprimer ×2</Button>
          <PayButton paid={paid} busy={isPaying} onClick={handlePay} />
        </>
      )}
    >
      <div className="space-y-6 p-5 sm:p-6">
        <section className="space-y-3">
          <h3 className="text-base font-semibold">Client</h3>
          {(reservation || isWalkIn) ? (
            <>
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary-soft font-heading text-lg font-semibold uppercase text-primary-ink" aria-hidden="true">{clientName.charAt(0)}</span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{clientName}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {isWalkIn ? 'Sans réservation' : order?.server_name ? `Servi par ${order.server_name}` : 'Avec réservation'}
                  </p>
                </div>
              </div>
              {adults > 0 && (
                <PriceLine label={`${adults} adulte${adults > 1 ? 's' : ''}`} priceM={customAdultPriceM} onPrice={setCustomAdultPriceM} totalM={multiplyMillimes(customAdultPriceM, adults)} disabled={paid} />
              )}
              {children > 0 && (
                <PriceLine label={`${children} enfant${children > 1 ? 's' : ''}`} priceM={customChildPriceM} onPrice={setCustomChildPriceM} totalM={multiplyMillimes(customChildPriceM, children)} disabled={paid} />
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Aucune réservation pour cette table.</p>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-base font-semibold">Consommation</h3>
          {orderItems.length > 0 ? (
            <>
              {orderItems.map((item, idx) => {
                const startPriceM = unitPriceToMillimes(item.unit_price);
                const currentPriceM = customItemPricesM[idx] ?? startPriceM;
                const setPriceM = (v: number) => {
                  setCustomItemPricesM((prev) => {
                    const next = [...prev];
                    while (next.length <= idx) next.push(unitPriceToMillimes(item.unit_price));
                    next[idx] = Math.max(0, Math.trunc(v));
                    return next;
                  });
                };
                return (
                  <PriceLine
                    key={idx}
                    label={`${item.quantity} × ${item.name}`}
                    priceM={currentPriceM}
                    onPrice={setPriceM}
                    startPriceM={startPriceM}
                    totalM={lineTotalMillimes(currentPriceM, item.quantity)}
                    disabled={paid}
                  />
                );
              })}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Aucun article dans cette commande.</p>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-base font-semibold">Remise</h3>
          <DiscountChips value={discountPercent} onChange={(pct) => toggleDiscount(pct)} options={DISCOUNT_OPTIONS} size="md" />
        </section>

        <section className="space-y-2">
          <Label htmlFor="invoice-note" className="font-heading text-base font-semibold">Remarque</Label>
          <Textarea id="invoice-note" value={remarque} onChange={(e) => setRemarque(e.target.value)} placeholder="Note interne (VIP, offert par l'établissement, problème signalé…)" rows={2} disabled={paid} />
        </section>

        <section className="space-y-2 rounded-2xl bg-muted p-4" aria-label="Récapitulatif">
          {adults > 0 && <Line label={`${adults} adulte${adults > 1 ? 's' : ''} × ${dt(adultUnitPriceM)}`} value={dt(multiplyMillimes(adultUnitPriceM, adults))} />}
          {children > 0 && <Line label={`${children} enfant${children > 1 ? 's' : ''} × ${dt(childUnitPriceM)}`} value={dt(multiplyMillimes(childUnitPriceM, children))} />}
          {orderTotalM > 0 && <Line label="Consommation" value={dt(orderTotalM)} tone={orderTotalM !== computedOrderTotalM ? 'changed' : undefined} />}
          {discountPercent > 0 && (
            <>
              <Line label="Sous-total" value={dt(subtotalM)} />
              <Line tone="discount" label={`Remise ${discountPercent}%`} value={`− ${dt(discountAmountM)}`} />
            </>
          )}
          <TotalLine label="Total net" valueM={finalTotalM} />
        </section>
      </div>
    </PaymentWindow>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

type Variant = 'paid' | 'both' | 'reservation' | 'order' | 'empty';

/** Same colours as the order page: pink for a reservation, blue for an order. */
const VARIANTS: Record<Variant, { label: string; tile: string; icon?: LucideIcon }> = {
  both: { label: 'Réservation et commande', tile: 'border-warning/50 bg-warning-soft text-warning-ink', icon: CreditCard },
  reservation: { label: 'Réservation', tile: 'border-rose-300 bg-rose-50 text-rose-800', icon: CreditCard },
  order: { label: 'Commande', tile: 'border-info/40 bg-info-soft text-info-ink', icon: CreditCard },
  paid: { label: 'Payée', tile: 'border-border bg-muted text-muted-foreground', icon: CheckCircle2 },
  empty: { label: 'Libre', tile: 'border-border bg-card text-muted-foreground hover:text-foreground' },
};

export default function Payment() {
  const { subscribe } = useFirestore();
  const [positions, setPositions]         = useState<PositionCategory[]>([]);
  const [reservations, setReservations]   = useState<Reservation[]>([]);
  const [tableOrders, setTableOrders]     = useState<TableOrder[]>([]);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [showWalkIn, setShowWalkIn]       = useState(false);
  const [loaded, setLoaded]               = useState(false);

  const day = useServiceDay();

  useEffect(() => {
    const unsubPositions = subscribe<PositionCategory>(
      'positions',
      (data) => {
        setPositions((data || []).filter((p) => p?.type?.trim()));
        setLoaded(true);
      },
      [],
    );

    const unsubReservations = subscribe<Reservation>(
      'reservations',
      (data) =>
        setReservations(
          (data || []).filter(
            (r) =>
              (r.status === 'confirmed' || r.status === 'checked-in') &&
              r.positionType?.trim() &&
              r.positionNumber?.trim(),
          ),
        ),
      [where('date', '==', day)],
    );

    const unsubOrders = subscribe<TableOrder>(
      'table_orders',
      (data) =>
        setTableOrders(
          (data || []).filter((o) => o.status && !['cancelled'].includes(o.status)),
        ),
      [where('created_at', '>=', Timestamp.fromDate(startOf(day)))],
    );

    return () => {
      unsubPositions();
      unsubReservations();
      unsubOrders();
    };
  }, [subscribe, day]);

  const reservationByTable = useMemo(() => {
    const map = new Map<string, Reservation>();
    reservations.forEach((r) => {
      const key = `${r.positionType!.trim()} ${r.positionNumber!.trim()}`;
      map.set(key, r);
    });
    return map;
  }, [reservations]);

  const orderByTable = useMemo(() => {
    const map = new Map<string, TableOrder>();
    tableOrders.forEach((o) => { if (o.table_number) map.set(o.table_number, o); });
    return map;
  }, [tableOrders]);

  const positionPriceLookup = useMemo(() => {
    const map = new Map<string, { price: number; childPrice: number }>();
    positions.forEach((p) => {
      map.set(p.type.trim().toLowerCase(), { price: norm(p.price), childPrice: norm(p.childPrice) });
    });
    return map;
  }, [positions]);

  const visiblePositions = useMemo(() =>
    [...positions]
      .filter((p) => p.available !== false)
      .map((p) => ({ ...p, count: Math.max(0, Number(p.count) || 0) }))
      .sort((a, b) => {
        const ao = Math.max(0, Number(a.display_order) || 0);
        const bo = Math.max(0, Number(b.display_order) || 0);
        return ao !== bo ? ao - bo : a.type.localeCompare(b.type, 'fr');
      }),
  [positions]);

  const getVariant = (label: string): Variant => {
    const res = reservationByTable.get(label);
    const ord = orderByTable.get(label);
    if (res?.paidAt != null || ord?.status === 'paid') return 'paid';
    const hasRes = !!res;
    const hasOrd = !!ord;
    if (hasRes && hasOrd) return 'both';
    if (hasRes) return 'reservation';
    if (hasOrd) return 'order';
    return 'empty';
  };

  const selectedReservation = selectedTable ? (reservationByTable.get(selectedTable) ?? null) : null;
  const selectedOrder       = selectedTable ? (orderByTable.get(selectedTable) ?? null) : null;
  const selectedPositionPrices = useMemo(() => {
    if (!selectedTable) return null;
    // Try from reservation positionType first
    if (selectedReservation?.positionType) {
      return positionPriceLookup.get(selectedReservation.positionType.trim().toLowerCase()) ?? null;
    }
    // For walk-in: derive position type from the table label prefix (e.g. "Parasol 2" → "Parasol")
    const matchedPos = visiblePositions.find((p) =>
      selectedTable.toLowerCase().startsWith(p.type.trim().toLowerCase()),
    );
    return matchedPos ? positionPriceLookup.get(matchedPos.type.trim().toLowerCase()) ?? null : null;
  }, [selectedTable, selectedReservation, positionPriceLookup, visiblePositions]);

  const counts = visiblePositions
    .flatMap((position) => Array.from({ length: position.count }, (_, i) => getVariant(`${position.type.trim()} ${i + 1}`)))
    .reduce<Partial<Record<Variant, number>>>((all, variant) => ({ ...all, [variant]: (all[variant] ?? 0) + 1 }), {});

  return (
    <div className="stagger space-y-6 text-foreground">
      <PageHeader
        icon={CreditCard}
        title="Paiement"
        description="Touchez une table pour voir sa facture et encaisser."
        actions={<Button size="lg" onClick={() => setShowWalkIn(true)}><UserPlus aria-hidden="true" />Sans réservation</Button>}
      />

      <ul className="flex flex-wrap gap-2" aria-label="Légende">
        {(['both', 'reservation', 'order', 'paid'] as const).map((variant) => (
          <li key={variant} className={cn('flex h-9 items-center gap-2 rounded-xl border px-3 text-sm font-semibold', VARIANTS[variant].tile)}>
            {VARIANTS[variant].label}
            <span className="font-heading text-base">{counts[variant] ?? 0}</span>
          </li>
        ))}
      </ul>

      {!loaded ? (
        <div className="space-y-4" aria-busy="true">{[1, 2].map((i) => <Skeleton key={i} className="h-56" />)}</div>
      ) : visiblePositions.length === 0 ? (
        <Panel><EmptyState icon={MapPin} title="Aucun espace" description="Ajoutez vos terrasses, parasols et cabanes dans Menus & tables." /></Panel>
      ) : visiblePositions.map((position) => {
        const zoneName = position.type.trim();
        return (
          <Panel
            key={position.id}
            title={zoneName}
            description={`${norm(position.price).toLocaleString('fr-FR')} DT par adulte, ${norm(position.childPrice).toLocaleString('fr-FR')} DT par enfant`}
            actions={<span className="text-sm text-muted-foreground">{position.count} table{position.count > 1 ? 's' : ''}</span>}
          >
            {position.count > 0 ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-2.5">
                {Array.from({ length: position.count }, (_, idx) => {
                  const tableLabel = `${zoneName} ${idx + 1}`;
                  const variant    = getVariant(tableLabel);
                  const res        = reservationByTable.get(tableLabel);
                  const ord        = orderByTable.get(tableLabel);
                  const adultCount = res ? norm(res.adults) : ord?.adults != null ? norm(ord.adults) : null;
                  const childCount = res ? norm(res.children) : ord?.children != null ? norm(ord.children) : null;
                  const { tile, label, icon: Icon } = VARIANTS[variant];
                  return (
                    <button
                      key={tableLabel}
                      type="button"
                      onClick={() => setSelectedTable(tableLabel)}
                      aria-label={`${tableLabel}, ${label.toLowerCase()}`}
                      className={cn(
                        'flex min-h-[76px] flex-col items-center justify-center gap-0.5 rounded-2xl border p-2 outline-none transition duration-200 ease-standard focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                        variant === 'paid' ? 'cursor-default' : 'hover:-translate-y-0.5 hover:shadow-level-2 active:scale-95',
                        tile,
                      )}
                    >
                      <span className="font-heading text-xl font-bold leading-tight">{idx + 1}</span>
                      {adultCount !== null && <span className="text-xs font-semibold">{adultCount} ad.{childCount ? ` ${childCount} enf.` : ''}</span>}
                      {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Aucune table dans cet espace.</p>
            )}
          </Panel>
        );
      })}

      {selectedTable && (
        <InvoiceDialog
          tableLabel={selectedTable}
          reservation={selectedReservation}
          order={selectedOrder}
          positionPrices={selectedPositionPrices}
          onClose={() => setSelectedTable(null)}
        />
      )}

      {showWalkIn && (
        <WalkInDialog
          positions={positions}
          onClose={() => setShowWalkIn(false)}
        />
      )}
    </div>
  );
}
