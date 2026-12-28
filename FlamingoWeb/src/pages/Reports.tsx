import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ClipboardList,
  FileBarChart,
  FileSpreadsheet,
  FileText,
  Fish,
  Package,
  Pencil,
  Plus,
  Receipt,
  Table2,
  Users,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { format, isToday, startOfToday } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Timestamp, where } from 'firebase/firestore';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { useFirestore } from '../hooks/useFirestore';
import { useAuth } from '../context/AuthContext';
import { AuditEntries, type AuditEntry } from '@/components/AuditEntries';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DayStepper } from '@/components/ui/date-stepper';
import { EmptyState, KpiCard, PageHeader, Panel } from '@/components/ui/page';
import { capitalize, plural } from '@/lib/utils';
import { paidTotal, quantityText, shoppingBySection, type Purchase } from '@/lib/ingredients';
import { dailyRevenue } from '../lib/daily-revenue';
import { ChargeDialog } from './reports/ChargeDialog';
import { DayResult, dt, Fold } from './reports/ReportPieces';

// ── Types ──────────────────────────────────────────────────────────────────────

interface Reservation {
  id: string;
  firstName: string;
  lastName: string;
  phone?: string;
  adults: number;
  children: number;
  date: string;
  time?: string;
  status: string;
  positionType: string;
  positionNumber?: string;
  totalPrice?: number;
}

interface Position {
  id: string;
  type: string;
  price: number;
  childPrice?: number;
}

interface InventoryItem {
  id: string;
  name: string;
  category?: string;
  buyPrice: number;
  sellPrice: number;
  stockQuantity?: number;
  quantity?: number;
  minStock?: number;
  minimumStock?: number;
  unit?: string;
}

interface SaleRecord {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitBuyPrice: number;
  unitSellPrice: number;
  totalCost: number;
  totalPrice: number;
  date: string;
  source?: string; // 'table_payment' | 'walkin_payment' | 'walkin_entry' | 'table_adjustment'
  tableLabel?: string;
}

interface PaymentRecord {
  id: string;
  workerId: string;
  amount: number;
  date: string;
  method?: string;
}

interface AdvanceRecord {
  id: string;
  workerId: string;
  amount: number;
  date: string;
  reason?: string;
}

interface PenaltyRecord {
  id: string;
  workerId: string;
  amount: number;
  date: string;
  reason?: string;
}

interface TableOrder {
  id: string;
  table_number: string;
  status?: string;
  items: Array<{ name: string; quantity: number; unit_price: number }>;
  total_price: number;
  grandTotal?: number;
  discountPercent?: number;
  clientName?: string;
  server_name?: string;
  source?: string;
  created_at?: any;
  voidedAt?: unknown; // set when a payment was cancelled
  customAdultPrice?: number;  // actual price paid per adult (may differ from position catalog)
  customChildPrice?: number;  // actual price paid per child
}

interface Worker {
  id: string;
  fullName: string;
}

interface DailyCharge {
  id: string;
  objet: string;
  montant: number;
  date: string;
  addedBy: string;
  addedByUid: string;
  createdAt?: any;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

const fmtDt = (n: number) => `${n.toFixed(2)} DT`;
const normalizeKey = (v: string) => v.trim().toLowerCase();

function tsToDate(ts: any): Date | null {
  if (!ts) return null;
  try {
    if (typeof ts.toDate === 'function') return ts.toDate();
    return new Date(ts);
  } catch { return null; }
}

function fmtTs(ts: any): string {
  const d = tsToDate(ts);
  if (!d) return '—';
  return d.toLocaleString('fr-FR', {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

const RESERVATION: Record<string, { label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' }> = {
  confirmed: { label: 'Arrivé', variant: 'success' },
  'checked-in': { label: 'Arrivé', variant: 'success' },
  pending: { label: 'En attente', variant: 'warning' },
  cancelled: { label: 'Annulé', variant: 'destructive' },
  absent: { label: 'Absent', variant: 'secondary' },
};

const METHOD: Record<string, string> = { cash: 'Espèces', transfer: 'Virement', check: 'Chèque' };

// ── Component ──────────────────────────────────────────────────────────────────

export default function Reports() {
  const { subscribe, create, update } = useFirestore();
  const { user, role }        = useAuth();
  const [date, setDate] = useState<Date>(startOfToday());

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [positions, setPositions]       = useState<Position[]>([]);
  const [inventory, setInventory]       = useState<InventoryItem[]>([]);
  const [sales, setSales]               = useState<SaleRecord[]>([]);
  const [payments, setPayments]         = useState<PaymentRecord[]>([]);
  const [advances, setAdvances]         = useState<AdvanceRecord[]>([]);
  const [penalties, setPenalties]       = useState<PenaltyRecord[]>([]);
  const [tableOrders, setTableOrders]   = useState<TableOrder[]>([]);
  const [workers, setWorkers]           = useState<Worker[]>([]);
  const [auditLogs, setAuditLogs]       = useState<AuditEntry[]>([]);
  const [dailyCharges, setDailyCharges] = useState<DailyCharge[]>([]);
  const [purchases, setPurchases]       = useState<Purchase[]>([]);

  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadingReservations, setLoadingReservations] = useState(true);

  const canAddCharge = role === 'admin' || role === 'responsable';
  /** Charge open in the window; 'new' to add one. */
  const [charge, setCharge] = useState<DailyCharge | 'new' | null>(null);

  useEffect(() => {
    const u1 = subscribe<Reservation>('reservations', (d) => { setReservations(d); setLoadingReservations(false); });
    const u2 = subscribe<Position>('positions',       (d) => setPositions(d));
    const u3 = subscribe<InventoryItem>('inventory',  (d) => setInventory(d));
    const u4 = subscribe<SaleRecord>('sales',         (d) => setSales(d));
    const u5 = subscribe<PaymentRecord>('payments',   (d) => setPayments(d));
    const u6 = subscribe<AdvanceRecord>('advances',   (d) => setAdvances(d));
    const u7 = subscribe<PenaltyRecord>('penalties',  (d) => setPenalties(d));
    const u8 = subscribe<Worker>('workers',           (d) => setWorkers(d));
    return () => { u1(); u2(); u3(); u4(); u5(); u6(); u7(); u8(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Date-scoped subscription for daily charges
  useEffect(() => {
    const chargesDateFilter = format(date, 'yyyy-MM-dd');
    const uCharges = subscribe<DailyCharge>(
      'daily_charges',
      (d) => setDailyCharges((d || []).filter((c) => c.date === chargesDateFilter)),
    );
    return () => { uCharges(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const saveCharge = (objet: string, montant: number) =>
    charge && charge !== 'new'
      ? update('daily_charges', charge.id, { objet, montant })
      : create('daily_charges', {
          objet,
          montant,
          date: format(date, 'yyyy-MM-dd'),
          addedBy: user?.displayName || user?.email || 'Inconnu',
          addedByUid: user?.uid || '',
        });

  // Date-scoped subscriptions
  useEffect(() => {
    const start = new Date(date); start.setHours(0, 0, 0, 0);
    const end   = new Date(date); end.setHours(23, 59, 59, 999);
    const ts = (d: Date) => Timestamp.fromDate(d);

    setLoadingOrders(true);
    const uOrders = subscribe<TableOrder>(
      'table_orders', (d) => { setTableOrders(d || []); setLoadingOrders(false); },
      [where('created_at', '>=', ts(start)), where('created_at', '<=', ts(end))],
    );
    const uAudit = subscribe<AuditEntry>(
      'audit_logs', (d) => setAuditLogs((d || []).sort((a, b) => {
        const ta = tsToDate(a.timestamp)?.getTime() ?? 0;
        const tb = tsToDate(b.timestamp)?.getTime() ?? 0;
        return tb - ta;
      })),
      [where('timestamp', '>=', ts(start)), where('timestamp', '<=', ts(end))],
    );
    const uPurchases = subscribe<Purchase>('purchases', setPurchases, [where('date', '==', format(date, 'yyyy-MM-dd'))]);
    return () => { uOrders(); uAudit(); uPurchases(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const selectedDate = format(date, 'yyyy-MM-dd');

  // ── Report computed ──────────────────────────────────────────────────────────

  const workerMap = useMemo(() => new Map(workers.map((w) => [w.id, w.fullName])), [workers]);

  const report = useMemo(() => {
    const safeNum = (v: unknown) => Math.max(0, Number(v) || 0);
    const dayCharges       = dailyCharges.filter((c) => c.date === selectedDate);
    const totalDailyCharges = dayCharges.reduce((s, c) => s + safeNum(c.montant), 0);

    const dayReservations          = reservations.filter((r) => r.date === selectedDate);
    const dayConfirmedReservations = dayReservations.filter((r) =>
      ['confirmed', 'checked-in'].includes(r.status));
    const positionMap = new Map(positions.map((p) => [normalizeKey(p.type), p]));

    // ── Table orders for the day ───────────────────────────────────────────────
    const dayTableOrders = tableOrders.filter((o) => {
      if (!o.created_at || o.status === 'cancelled') return false;
      try {
        const d = tsToDate(o.created_at);
        return d ? format(d, 'yyyy-MM-dd') === selectedDate : false;
      } catch { return false; }
    });

    // Map table_number → paid order (to read actual custom adult/child prices)
    const paidOrderByTable = new Map<string, TableOrder>();
    dayTableOrders.filter((o) => o.status === 'paid').forEach((o) => {
      if (o.table_number) paidOrderByTable.set(o.table_number, o);
    });

    // ── Revenue = grandTotal des tables payées (entrées + conso - remises, tout inclus)
    const daySales    = sales.filter((s) => s.date === selectedDate);
    const dayAdvances = advances.filter((a) => a.date === selectedDate);
    const dayPayments = payments.filter((p) => p.date === selectedDate);
    const dayPenalties= penalties.filter((p) => p.date === selectedDate);

    const saleRevenue = (x: SaleRecord) => safeNum(x.totalPrice || safeNum(x.quantity) * safeNum(x.unitSellPrice));
    // Entrées sans réservation : déjà incluses dans le grandTotal de leur table,
    // comptées à part seulement si la table n'a aucun paiement ce jour-là.
    const revenue = dailyRevenue(
      dayTableOrders
        .filter((o) => o.status === 'paid')
        .map((o) => ({ table: o.table_number || '', total: safeNum(o.grandTotal) })),
      daySales
        .filter((x) => x.source === 'walkin_entry')
        .map((x) => ({ table: x.tableLabel || '', amount: saleRevenue(x) })),
      dayTableOrders.filter((o) => o.voidedAt).map((o) => o.table_number || ''),
    );
    const paidTablesRevenue  = revenue.tables;
    const walkInEntryRevenue = revenue.separateEntries;
    // Coût des marchandises vendues (dépense, pas revenu)
    const productCost = daySales.reduce((s, x) => s + safeNum(x.totalCost || safeNum(x.quantity) * safeNum(x.unitBuyPrice)), 0);

    const workerAdvancesTotal = dayAdvances.reduce((s, x) => s + safeNum(x.amount), 0);
    const workerPaymentsTotal = dayPayments.reduce((s, x) => s + safeNum(x.amount), 0);
    const workerPenalties     = dayPenalties.reduce((s, x) => s + safeNum(x.amount), 0);
    const totalClients        = dayConfirmedReservations.reduce((s, r) => s + r.adults + r.children, 0);

    // ── Comptage réservations ─────────────────────────────────────────────────
    const totalReservationsCount = dayReservations.length;
    const cancelledCount         = dayReservations.filter((r) => r.status === 'cancelled').length;
    const confirmedCount         = dayConfirmedReservations.length;

    const totalRevenue  = revenue.total;
    // Counted on the day of the shopping; paying the account later is not a second expense.
    const dayPurchases = purchases.filter((p) => p.date === selectedDate);
    const purchasesTotal = paidTotal(dayPurchases);
    const shopping = shoppingBySection(dayPurchases);
    const totalExpenses = workerAdvancesTotal + workerPaymentsTotal + productCost + purchasesTotal;
    const netProfit     = totalRevenue - totalExpenses - totalDailyCharges;

    // Comptage des poissons — tous les articles dont le nom contient "poisson"
    const fishMap = new Map<string, number>();
    dayTableOrders.forEach((order) => {
      (order.items || []).forEach((item) => {
        if (item.name.toLowerCase().includes('poisson')) {
          const key = item.name.trim();
          fishMap.set(key, (fishMap.get(key) ?? 0) + Number(item.quantity || 0));
        }
      });
    });
    const fishBreakdown = [...fishMap.entries()].sort((a, b) => b[1] - a[1]);
    const totalFishSold = fishBreakdown.reduce((s, [, qty]) => s + qty, 0);

    return {
      dayReservations, dayConfirmedReservations,
      daySales, dayAdvances, dayPayments, dayPenalties, dayTableOrders,
      dayCharges, totalDailyCharges,
      paidOrderByTable,
      totalClients, paidTablesRevenue, walkInEntryRevenue,
      productCost, purchasesTotal, shopping,
      totalReservationsCount, cancelledCount, confirmedCount,
      workerAdvancesTotal, workerPaymentsTotal, workerPenalties,
      totalRevenue, totalExpenses, netProfit,
      totalProductUnitsSold: daySales.reduce((s, x) => s + x.quantity, 0),
      stockValue: inventory.reduce((s, i) => safeNum(i.buyPrice) * (i.stockQuantity ?? i.quantity ?? 0), 0),
      totalFishSold,
      fishBreakdown,
    };
  }, [reservations, positions, inventory, sales, payments, advances, penalties, tableOrders, dailyCharges, purchases, selectedDate]);

  /** Entry price of a reservation: what was paid, else what was agreed, else the price list. Null when unknown. */
  const reservationAmount = (r: Reservation): number | null => {
    const tableLabel = `${r.positionType?.trim() ?? ''} ${r.positionNumber?.trim() ?? ''}`.trim();
    const paidOrd = report.paidOrderByTable.get(tableLabel);
    if (paidOrd && paidOrd.customAdultPrice !== undefined) {
      const ap = Math.max(0, Number(paidOrd.customAdultPrice) || 0);
      const cp = paidOrd.customChildPrice !== undefined ? Math.max(0, Number(paidOrd.customChildPrice) || 0) : Math.round(ap * 0.5);
      return r.adults * ap + r.children * cp;
    }
    if (typeof r.totalPrice === 'number' && r.totalPrice > 0) return r.totalPrice;
    const pos = positions.find((p) => normalizeKey(p.type) === normalizeKey(r.positionType || ''));
    const ap = pos?.price ?? 0;
    return r.adults * ap + r.children * (pos?.childPrice ?? Math.round(ap * 0.5)) || null;
  };

  // ── PDF Bilan Journalier (style Commandes du Jour) ───────────────────────────

  const exportPdf = () => {
    const doc  = new jsPDF();
    const W    = doc.internal.pageSize.getWidth();
    const PAD  = 12;
    let y      = 0;
    let pageNum = 1;

    // ── Helpers ─────────────────────────────────────────────────────────────
    const footer = () => {
      doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(160);
      doc.text(`Flamingo Coucou Beach — Bilan Journalier — Page ${pageNum}`, W / 2, 291, { align: 'center' });
      doc.setTextColor(0);
    };

    const newPage = () => {
      footer();
      doc.addPage();
      pageNum++;
      y = 14;
      doc.setTextColor(0);
    };

    const chk = (h: number) => { if (y + h > 282) newPage(); };

    const txt = (text: string, x: number, yy: number, size = 10, bold = false,
                  color: [number,number,number] = [0,0,0], align: 'left'|'center'|'right' = 'left') => {
      doc.setFontSize(size);
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setTextColor(...color);
      doc.text(text, x, yy, { align });
      doc.setTextColor(0);
    };

    // Bandeau de section (navy)
    const sectionHeader = (title: string) => {
      chk(14);
      doc.setFillColor(26, 54, 93);
      doc.rect(PAD, y, W - PAD * 2, 10, 'F');
      txt(title, PAD + 3, y + 7, 10, true, [255,255,255]);
      y += 14;
    };

    // Ligne label : valeur (alignée à droite)
    const row = (label: string, value: string, bold = false,
                 valColor: [number,number,number] = [0,0,0]) => {
      chk(7);
      doc.setFillColor(252, 252, 252);
      doc.rect(PAD, y - 4, W - PAD * 2, 7, 'F');
      doc.setDrawColor(230); doc.rect(PAD, y - 4, W - PAD * 2, 7, 'S');
      txt(label, PAD + 2, y, 9, bold);
      txt(value, W - PAD - 2, y, 9, bold, valColor, 'right');
      y += 7;
    };

    // ── EN-TÊTE ──────────────────────────────────────────────────────────────
    doc.setFillColor(255, 122, 133);
    doc.rect(0, 0, W, 22, 'F');
    txt('FLAMINGO COUCOU BEACH', 14, 14, 14, true, [255,255,255]);
    txt('BILAN JOURNALIER', W - 14, 14, 9, false, [255,255,255], 'right');
    y = 28;

    txt(format(date, 'EEEE dd MMMM yyyy', { locale: fr }), PAD, y, 11, true);
    y += 6;
    txt(`Généré le ${format(new Date(), 'dd/MM/yyyy à HH:mm', { locale: fr })}`, PAD, y, 8, false, [150,150,150]);
    y += 10;

    // ── GRILLE KPIs (4 cases) ─────────────────────────────────────────────────
    const kpiW = (W - PAD * 2) / 4;
    const kpiH = 22;
    const kpis = [
      { label: 'REVENUS', value: fmtDt(report.totalRevenue), color: [255,122,133] as [number,number,number] },
      { label: 'DÉPENSES', value: fmtDt(report.totalExpenses), color: [230,57,70] as [number,number,number] },
      { label: 'BÉNÉFICE NET', value: fmtDt(report.netProfit),
        color: (report.netProfit >= 0 ? [16,185,129] : [230,57,70]) as [number,number,number] },
      { label: 'CLIENTS', value: report.totalClients.toString(), color: [26,54,93] as [number,number,number] },
    ];
    kpis.forEach((k, i) => {
      const x = PAD + i * kpiW;
      doc.setFillColor(248, 248, 252);
      doc.setDrawColor(200);
      doc.rect(x, y, kpiW, kpiH, 'FD');
      txt(k.value, x + kpiW / 2, y + 12, 12, true, k.color, 'center');
      txt(k.label, x + kpiW / 2, y + 19, 7, false, [120,120,120], 'center');
    });
    y += kpiH + 8;

    // ── RÉSUMÉ FINANCIER ─────────────────────────────────────────────────────
    sectionHeader('RÉSUMÉ FINANCIER');
    row('Revenus tables payées',          fmtDt(report.paidTablesRevenue));
    if (report.walkInEntryRevenue > 0)
      row('Entrées walk-in',             fmtDt(report.walkInEntryRevenue));
    row('Coût produits vendus',           fmtDt(report.productCost), false, [200,50,50]);
    report.shopping.forEach(({ name, about, paid }) => row(`Achats ${name} (${about.replace('…', '')})`, fmtDt(paid), false, [200,50,50]));
    row('Avances travailleurs',     fmtDt(report.workerAdvancesTotal), false, [200,50,50]);
    row('Paiements travailleurs',   fmtDt(report.workerPaymentsTotal), false, [200,50,50]);
    if (report.totalDailyCharges > 0)
      row('Charges du jour',        `− ${fmtDt(report.totalDailyCharges)}`, false, [180,0,0]);
    y += 2;
    const profColor: [number,number,number] = report.netProfit >= 0 ? [16,185,129] : [230,57,70];
    chk(9);
    doc.setFillColor(...(report.netProfit >= 0 ? [240,255,248] as [number,number,number] : [255,240,240] as [number,number,number]));
    doc.rect(PAD, y - 4, W - PAD * 2, 9, 'F');
    txt('BÉNÉFICE NET', PAD + 2, y + 2, 11, true, profColor);
    txt(fmtDt(report.netProfit), W - PAD - 2, y + 2, 11, true, profColor, 'right');
    y += 12;

    // ── ACTIVITÉ ─────────────────────────────────────────────────────────────
    sectionHeader('ACTIVITÉ DU JOUR');
    row('Réservations du jour',  `${report.totalReservationsCount}`);
    row('  Confirmées',          `${report.confirmedCount}`,  false, [16,185,129]);
    row('  Annulées',            `${report.cancelledCount}`,  false, [200,50,50]);
    row('Clients total',            report.totalClients.toString());
    row('Commandes tables',         report.dayTableOrders.length.toString());
    row('Ventes produits (unités)', report.totalProductUnitsSold.toString());
    row('Valeur stock actuel',      fmtDt(report.stockValue));
    if (report.totalFishSold > 0) {
      row(`Poissons sortis`, `${report.totalFishSold} portion${report.totalFishSold !== 1 ? 's' : ''}`,
          true, [30,100,180]);
    }
    y += 4;

    // ── POISSONS ─────────────────────────────────────────────────────────────
    if (report.fishBreakdown.length > 0) {
      sectionHeader(`POISSONS SORTIS — ${report.totalFishSold} PORTIONS`);
      report.fishBreakdown.forEach(([name, qty]) => {
        row(name, `${qty} portion${qty > 1 ? 's' : ''}`, false, [30,100,180]);
      });
      y += 4;
    }

    // ── RÉSERVATIONS ─────────────────────────────────────────────────────────
    sectionHeader(`RÉSERVATIONS (${report.dayReservations.length})`);
    if (report.dayReservations.length === 0) {
      chk(8); txt('Aucune réservation pour ce jour.', PAD + 2, y, 9, false, [180,180,180]); y += 8;
    } else {
      const posMap = new Map(positions.map((p) => [normalizeKey(p.type), p]));
      report.dayReservations.forEach((r) => {
        const tableLabel = `${r.positionType?.trim() ?? ''} ${r.positionNumber?.trim() ?? ''}`.trim();
        const paidOrd    = report.paidOrderByTable.get(tableLabel);
        let ap: number, cp: number, amt: string, hasPriceBreakdown: boolean;
        if (paidOrd && paidOrd.customAdultPrice !== undefined) {
          ap = Math.max(0, Number(paidOrd.customAdultPrice) || 0);
          cp = paidOrd.customChildPrice !== undefined ? Math.max(0, Number(paidOrd.customChildPrice) || 0) : Math.round(ap * 0.5);
          amt = fmtDt(r.adults * ap + r.children * cp);
          hasPriceBreakdown = ap > 0;
        } else {
          const posData = posMap.get(normalizeKey(r.positionType || ''));
          ap = posData?.price ?? 0;
          cp = posData?.childPrice ?? Math.round(ap * 0.5);
          const computedAmt = r.adults * ap + r.children * cp;
          amt = (typeof r.totalPrice === 'number' && r.totalPrice > 0)
            ? fmtDt(r.totalPrice)
            : computedAmt > 0 ? fmtDt(computedAmt) : '—';
          hasPriceBreakdown = ap > 0;
        }
        const blockH     = hasPriceBreakdown ? 20 : 13;

        chk(blockH + 4);
        const name   = `${r.firstName || ''} ${r.lastName || ''}`.trim() || '—';
        const pos    = `${r.positionType || ''}${r.positionNumber ? ` N°${r.positionNumber}` : ''}`;
        const status = r.status === 'confirmed' ? 'CONFIRMÉ' : r.status === 'absent' ? 'ABSENT'
                     : r.status === 'cancelled' ? 'ANNULÉ' : r.status.toUpperCase();
        const stColor: [number,number,number] =
          r.status === 'confirmed' ? [16,185,129] : r.status === 'absent' ? [245,158,11] : [200,50,50];

        doc.setFillColor(249, 250, 251); doc.setDrawColor(230);
        doc.rect(PAD, y - 4, W - PAD * 2, blockH, 'FD');
        txt(name, PAD + 2, y, 9, true);
        txt(status, W - PAD - 2, y, 8, true, stColor, 'right');
        y += 5;
        txt(`${pos}${r.time ? `  ·  ${r.time}` : ''}`, PAD + 3, y, 8, false, [100,100,100]);
        txt(amt, W - PAD - 2, y, 8, true, [50,50,50], 'right');
        if (hasPriceBreakdown) {
          y += 5;
          const breakdown = r.children > 0
            ? `${r.adults} AD × ${fmtDt(ap)}  +  ${r.children} ENF × ${fmtDt(cp)}`
            : `${r.adults} AD × ${fmtDt(ap)}`;
          txt(breakdown, PAD + 3, y, 7, false, [130, 130, 130]);
        }
        y += 9;
      });
    }
    y += 4;

    // ── COMMANDES & FACTURES ─────────────────────────────────────────────────
    sectionHeader(`COMMANDES & FACTURES (${report.dayTableOrders.length} tables)`);
    if (report.dayTableOrders.length === 0) {
      chk(8); txt('Aucune commande enregistrée.', PAD + 2, y, 9, false, [180,180,180]); y += 8;
    } else {
      report.dayTableOrders.forEach((order) => {
        const facture = order.grandTotal ?? order.total_price ?? 0;
        const server  = order.server_name?.trim() || '';
        const client  = order.clientName?.trim() || '';
        chk(14);
        // Bandeau table
        doc.setFillColor(26, 54, 93);
        doc.rect(PAD, y - 2, W - PAD * 2, 11, 'F');
        txt(`Table ${order.table_number}`, PAD + 3, y + 6, 11, true, [255,255,255]);
        txt(fmtDt(facture), W - PAD - 3, y + 6, 11, true, [255,122,133], 'right');
        y += 13;
        // Serveur + client
        if (server) { chk(6); txt(`Serveur : ${server}`, PAD + 3, y, 8, true, [255,122,133]); y += 6; }
        if (client) { chk(6); txt(`Client : ${client}`, PAD + 3, y, 8, false, [100,100,100]); y += 6; }
        if (order.discountPercent) { chk(6); txt(`Remise ${order.discountPercent}%`, PAD + 3, y, 8, false, [200,100,0]); y += 6; }
        // Items
        (order.items || []).forEach((item) => {
          chk(6);
          doc.setFillColor(252,252,252); doc.setDrawColor(235);
          doc.rect(PAD + 2, y - 4, W - PAD * 2 - 4, 6, 'FD');
          txt(`×${item.quantity}  ${item.name}`, PAD + 4, y, 8);
          txt(fmtDt(item.unit_price * item.quantity), W - PAD - 4, y, 8, false, [50,50,50], 'right');
          y += 6;
        });
        y += 4;
      });
    }

    // ── VENTES PRODUITS ───────────────────────────────────────────────────────
    if (report.daySales.length > 0) {
      sectionHeader(`VENTES PRODUITS (${report.daySales.length} articles)`);
      report.daySales.forEach((s) => {
        row(`${s.productName}  ×${s.quantity}`, fmtDt(s.totalPrice));
      });
      y += 4;
    }

    // ── MOUVEMENTS FINANCIERS TRAVAILLEURS ────────────────────────────────────
    const hasFinances = report.dayAdvances.length > 0 || report.dayPayments.length > 0 || report.dayPenalties.length > 0;
    if (hasFinances) {
      sectionHeader('TRAVAILLEURS — MOUVEMENTS FINANCIERS');
      report.dayAdvances.forEach((a) => {
        const name = workerMap.get(a.workerId) || a.workerId;
        row(`Avance — ${name}${a.reason ? ` (${a.reason})` : ''}`, fmtDt(a.amount), false, [200,120,0]);
      });
      report.dayPayments.forEach((p) => {
        const name = workerMap.get(p.workerId) || p.workerId;
        row(`Paiement — ${name}${(p as any).method ? ` · ${(p as any).method}` : ''}`, fmtDt(p.amount), false, [200,50,200]);
      });
      report.dayPenalties.forEach((p) => {
        const name = workerMap.get(p.workerId) || p.workerId;
        row(`Pénalité — ${name}${p.reason ? ` (${p.reason})` : ''}`, fmtDt(p.amount), false, [200,50,50]);
      });
      y += 4;
    }

    // ── CHARGES DU JOUR ────────────────────────────────────────────────────────
    if (report.dayCharges.length > 0) {
      sectionHeader(`CHARGES DU JOUR — TOTAL : ${fmtDt(report.totalDailyCharges)}`);
      report.dayCharges.forEach((c) => {
        const dateLabel = c.createdAt
          ? tsToDate(c.createdAt)?.toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) ?? ''
          : '';
        const label = dateLabel ? `${c.objet}  ·  ${dateLabel}` : c.objet;
        row(label, `− ${fmtDt(c.montant)}`, false, [180,0,0]);
      });
      y += 4;
    }

    // ── JOURNAL AUDIT ─────────────────────────────────────────────────────────
    sectionHeader(`JOURNAL DES MODIFICATIONS (${auditLogs.length} entrées)`);
    if (auditLogs.length === 0) {
      chk(8); txt('Aucune modification enregistrée ce jour.', PAD + 2, y, 9, false, [180,180,180]); y += 8;
    } else {
      [...auditLogs].reverse().forEach((log) => {
        chk(7);
        const platform  = log.platform === 'android' ? '[Android]' : '[Web]';
        const detail    = log.details ? `  ${JSON.stringify(log.details).slice(0,45)}` : '';
        doc.setFillColor(252,252,252); doc.setDrawColor(235);
        doc.rect(PAD, y - 4, W - PAD * 2, 6, 'FD');
        txt(`${fmtTs(log.timestamp)}  ${platform}  ${log.userName}  →  ${log.action}  /  ${log.collection}${detail}`,
            PAD + 2, y, 7, false, [80,80,80]);
        y += 6;
      });
    }

    footer();
    doc.save(`bilan-journalier-${selectedDate}.pdf`);
  };

  // ── Bilan par Table PDF ───────────────────────────────────────────────────
  // Chaque table : réservation (AD × prix + ENF × prix) + commandes + total net

  const exportCommandesDuJour = () => {
    const doc = new jsPDF();
    const W   = doc.internal.pageSize.getWidth();
    const PAD = 12;
    let y      = 14;
    let pageNum = 1;

    const addPage = () => {
      doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(160);
      doc.text(`Flamingo Coucou Beach — Bilan par Table — Page ${pageNum}`, W / 2, 290, { align: 'center' });
      doc.addPage(); y = 14; pageNum++;
      doc.setTextColor(0);
    };
    const chk  = (h = 10) => { if (y + h > 278) addPage(); };
    const txt  = (text: string, x: number, yy: number, size = 9, bold = false,
                  color: [number,number,number] = [0,0,0], align: 'left'|'center'|'right' = 'left') => {
      doc.setFontSize(size); doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setTextColor(...color); doc.text(text, x, yy, { align }); doc.setTextColor(0);
    };
    const lineR = (left: string, right: string, size = 9, bold = false,
                   lColor: [number,number,number] = [80,80,80], rColor: [number,number,number] = [0,0,0]) => {
      chk(size * 0.6 + 4);
      doc.setFontSize(size); doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setTextColor(...lColor); doc.text(left,  PAD + 2, y);
      doc.setTextColor(...rColor); doc.text(right, W - PAD - 2, y, { align: 'right' });
      doc.setTextColor(0);
      y += size * 0.6 + 4;
    };
    const sep  = (color = 200) => { chk(5); y += 2; doc.setDrawColor(color); doc.line(PAD, y, W - PAD, y); y += 4; };

    // Lookups
    const posMap = new Map(positions.map((p) => [normalizeKey(p.type), p]));
    const resByTable = new Map<string, Reservation>();
    report.dayReservations.forEach((r) => {
      if (r.positionType?.trim() && r.positionNumber?.trim()) {
        resByTable.set(`${r.positionType.trim()} ${r.positionNumber.trim()}`, r);
      }
    });

    // ── En-tête ────────────────────────────────────────────────────────────
    doc.setFillColor(26, 54, 93);
    doc.rect(0, 0, W, 22, 'F');
    txt('FLAMINGO COUCOU BEACH', 14, 14, 14, true, [255,255,255]);
    txt('BILAN PAR TABLE', W - 14, 14, 9, false, [255,255,255], 'right');
    y = 30;
    txt(format(date, 'EEEE dd MMMM yyyy', { locale: fr }), PAD, y, 12, true);
    y += 7;
    txt(`Généré le ${format(new Date(), 'dd/MM/yyyy à HH:mm', { locale: fr })}`, PAD, y, 8, false, [130,130,130]);
    y += 10;

    // ── Récapitulatif global ───────────────────────────────────────────────
    // On inclut les réservations confirmées sans commande aussi
    const allTables = new Set<string>();
    report.dayTableOrders.forEach((o) => { if (o.table_number) allTables.add(o.table_number); });
    report.dayReservations.filter((r) => r.status === 'confirmed' && r.positionType && r.positionNumber)
      .forEach((r) => allTables.add(`${(r.positionType ?? '').trim()} ${(r.positionNumber ?? '').trim()}`));

    let globalRes   = 0;
    let globalOrders = 0;
    allTables.forEach((label) => {
      const res     = resByTable.get(label);
      const paidOrd = report.paidOrderByTable.get(label);
      let entryAmt  = 0;
      if (res) {
        const customAp = paidOrd?.customAdultPrice;
        if (customAp !== undefined) {
          const ap = Math.max(0, Number(customAp) || 0);
          const cp = paidOrd?.customChildPrice !== undefined ? Math.max(0, Number(paidOrd.customChildPrice) || 0) : Math.round(ap * 0.5);
          entryAmt = (res.adults ?? 0) * ap + (res.children ?? 0) * cp;
        } else {
          const pos = posMap.get(normalizeKey(res.positionType || ''));
          const ap  = pos?.price ?? 0;
          const cp  = pos?.childPrice ?? Math.round(ap * 0.5);
          entryAmt  = (res.adults ?? 0) * ap + (res.children ?? 0) * cp;
        }
      }
      globalRes += entryAmt;
      const ord = report.dayTableOrders.find((o) => o.table_number === label);
      globalOrders += (ord?.items || []).reduce((s, i) => s + i.unit_price * i.quantity, 0);
    });

    chk(28);
    const kpiW = (W - PAD * 2) / 3;
    [
      { label: 'TABLES', value: allTables.size.toString(), color: [26,54,93] as [number,number,number] },
      { label: 'ENTRÉES', value: fmtDt(globalRes), color: [255,122,133] as [number,number,number] },
      { label: 'CONSOMMATION', value: fmtDt(globalOrders), color: [16,185,129] as [number,number,number] },
    ].forEach((k, i) => {
      const x = PAD + i * kpiW;
      doc.setFillColor(248,248,252); doc.setDrawColor(210);
      doc.rect(x, y, kpiW, 20, 'FD');
      txt(k.value, x + kpiW / 2, y + 11, 11, true, k.color, 'center');
      txt(k.label,  x + kpiW / 2, y + 18, 7,  false, [120,120,120], 'center');
    });
    y += 26;

    // ── Détail par table ───────────────────────────────────────────────────
    const sortedTables = [...allTables].sort();

    if (sortedTables.length === 0) {
      txt('Aucune table pour ce jour.', PAD, y, 10, false, [150,150,150]);
    } else {
      sortedTables.forEach((tableLabel, idx) => {
        const res      = resByTable.get(tableLabel);
        const order    = report.dayTableOrders.find((o) => o.table_number === tableLabel);
        const items    = order?.items || [];
        const discount = order?.discountPercent ?? 0;
        const client   = res
          ? `${res.firstName || ''} ${res.lastName || ''}`.trim() || '—'
          : order?.clientName?.trim() || '—';
        const server   = order?.server_name?.trim() || '';

        // Prix réservation — custom si payé avec prix modifiés, sinon catalogue
        const nbAd  = res?.adults ?? 0;
        const nbEnf = res?.children ?? 0;
        const paidOrdT = report.paidOrderByTable.get(tableLabel);
        let ap: number, cp: number;
        if (paidOrdT?.customAdultPrice !== undefined) {
          ap = Math.max(0, Number(paidOrdT.customAdultPrice) || 0);
          cp = paidOrdT.customChildPrice !== undefined ? Math.max(0, Number(paidOrdT.customChildPrice) || 0) : Math.round(ap * 0.5);
        } else {
          const pos = res ? posMap.get(normalizeKey(res.positionType || '')) : null;
          ap = pos?.price ?? 0;
          cp = pos?.childPrice ?? Math.round(ap * 0.5);
        }
        const resTotal = nbAd * ap + nbEnf * cp;

        // Prix commande
        const orderTotal = items.reduce((s, i) => s + i.unit_price * i.quantity, 0);

        // Total combiné
        const subtotal      = resTotal + orderTotal;
        const discountAmt   = Math.round(subtotal * discount) / 100;
        const netTotal      = subtotal - discountAmt;

        // ── Bandeau table ─────────────────────────────────────────────────
        chk(20);
        doc.setFillColor(26, 54, 93);
        doc.rect(PAD, y - 2, W - PAD * 2, 13, 'F');
        txt(`TABLE  ${tableLabel.toUpperCase()}`, PAD + 4, y + 7, 12, true, [255,255,255]);
        txt(fmtDt(netTotal), W - PAD - 4, y + 7, 12, true, [255,122,133], 'right');
        y += 16;

        // Infos
        if (client !== '—') {
          chk(6);
          txt(`Client : ${client}`, PAD + 2, y, 8, false, [60,60,60]);
          y += 6;
        }
        if (server) {
          chk(6);
          txt(`Serveur : ${server}`, PAD + 2, y, 8, false, [26,54,93]);
          y += 6;
        }
        if (order?.source === 'walkin') {
          chk(6);
          txt('Walk-in (sans réservation)', PAD + 2, y, 8, false, [150,100,0]);
          y += 6;
        }
        y += 2;

        // ── Section RÉSERVATION ───────────────────────────────────────────
        if (res && (nbAd > 0 || nbEnf > 0)) {
          chk(8);
          doc.setFillColor(240, 244, 250); doc.setDrawColor(200);
          doc.rect(PAD, y - 3, W - PAD * 2, 7, 'FD');
          txt('RÉSERVATION', PAD + 3, y + 2, 8, true, [26,54,93]);
          y += 8;

          if (nbAd > 0 && ap > 0) {
            lineR(
              `${nbAd} Adulte${nbAd > 1 ? 's' : ''} × ${fmtDt(ap)}`,
              fmtDt(nbAd * ap),
              9, false, [50,50,50], [50,50,50]
            );
          }
          if (nbEnf > 0 && cp > 0) {
            lineR(
              `${nbEnf} Enfant${nbEnf > 1 ? 's' : ''} × ${fmtDt(cp)}`,
              fmtDt(nbEnf * cp),
              9, false, [50,50,50], [150,100,0]
            );
          }
          if (resTotal > 0) {
            chk(6);
            doc.setFillColor(240,248,240); doc.setDrawColor(180);
            doc.rect(PAD, y - 3, W - PAD * 2, 7, 'FD');
            txt('Sous-total entrée', PAD + 3, y + 2, 8, true, [16,130,90]);
            txt(fmtDt(resTotal), W - PAD - 3, y + 2, 8, true, [16,130,90], 'right');
            y += 9;
          }
        }

        // ── Section COMMANDE ─────────────────────────────────────────────
        chk(8);
        doc.setFillColor(250, 245, 240); doc.setDrawColor(200);
        doc.rect(PAD, y - 3, W - PAD * 2, 7, 'FD');
        txt('CONSOMMATION', PAD + 3, y + 2, 8, true, [180,80,20]);
        y += 8;

        if (items.length === 0) {
          chk(6);
          txt('(aucune commande)', PAD + 3, y, 8, false, [180,180,180]);
          y += 7;
        } else {
          // En-tête colonnes
          chk(7);
          doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(120,120,120);
          doc.text('Article',   PAD + 3, y);
          doc.text('Qté',       W / 2, y, { align: 'center' });
          doc.text('P.U.',      W - 50, y);
          doc.text('Total',     W - PAD - 3, y, { align: 'right' });
          doc.setTextColor(0); y += 4;
          doc.setDrawColor(210); doc.line(PAD, y, W - PAD, y); y += 4;

          items.forEach((item) => {
            chk(7);
            doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(30,30,30);
            doc.text(item.name.slice(0, 36), PAD + 3, y);
            doc.text(`×${item.quantity}`,    W / 2, y, { align: 'center' });
            doc.text(fmtDt(item.unit_price), W - 50, y);
            doc.text(fmtDt(item.unit_price * item.quantity), W - PAD - 3, y, { align: 'right' });
            doc.setTextColor(0);
            y += 6;
          });
          // Sous-total commande
          chk(6);
          sep(210);
          txt('Sous-total commande', PAD + 3, y, 8, true, [180,80,20]);
          txt(fmtDt(orderTotal),    W - PAD - 3, y, 8, true, [180,80,20], 'right');
          y += 7;
        }

        // ── Remise & Total net ────────────────────────────────────────────
        if (discount > 0) {
          chk(14);
          sep(200);
          lineR('Sous-total :', fmtDt(subtotal), 9, false, [80,80,80], [80,80,80]);
          lineR(`Remise ${discount}% :`, `− ${fmtDt(discountAmt)}`, 9, false, [180,50,50], [180,50,50]);
        } else {
          sep(210);
        }
        // Ligne TOTAL NET
        chk(12);
        doc.setFillColor(26,54,93);
        doc.rect(PAD, y - 3, W - PAD * 2, 11, 'F');
        txt('TOTAL NET', PAD + 4, y + 5, 10, true, [255,255,255]);
        txt(fmtDt(netTotal), W - PAD - 4, y + 5, 11, true, [255,122,133], 'right');
        y += 16;

        if (idx < sortedTables.length - 1) {
          chk(10); y += 4;
          doc.setDrawColor(100); doc.setLineWidth(0.5);
          doc.line(PAD, y, W - PAD, y); doc.setLineWidth(0.2);
          y += 8;
        }
      });
    }

    // Pied de page
    doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(160);
    doc.text(`Flamingo Coucou Beach — Bilan par Table — Page ${pageNum}`, W / 2, 290, { align: 'center' });

    doc.save(`bilan-par-table-${selectedDate}.pdf`);
  };

  // ── Stock PDF (inchangé mais amélioré en-tête) ────────────────────────────

  const exportStockPdf = () => {
    const doc = new jsPDF();
    const W = doc.internal.pageSize.getWidth();
    let y = 14;

    const chk = () => { if (y > 270) { doc.addPage(); y = 14; } };
    const line = (text: string, size = 10, bold = false) => {
      chk();
      doc.setFontSize(size);
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.text(text, 14, y);
      y += size * 0.5 + 2;
    };
    const sep = () => { y += 2; doc.setDrawColor(180); doc.line(14, y, W - 14, y); y += 4; };

    doc.setFillColor(26, 54, 93);
    doc.rect(0, 0, W, 20, 'F');
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    doc.text('FLAMINGO COUCOU BEACH', 14, 13);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text('BILAN STOCK', W - 14, 13, { align: 'right' });
    doc.setTextColor(0);
    y = 28;

    line(`Date : ${format(date, 'dd MMMM yyyy', { locale: fr })}`, 11, true);
    sep();

    const getQty = (i: InventoryItem) => i.stockQuantity ?? i.quantity ?? 0;
    const getMin = (i: InventoryItem) => i.minStock ?? i.minimumStock ?? 0;
    const stockValue    = inventory.reduce((s, i) => s + (i.buyPrice || 0) * getQty(i), 0);
    const criticalItems = inventory.filter((i) => getQty(i) > 0 && getQty(i) <= getMin(i));
    const outOfStock    = inventory.filter((i) => getQty(i) === 0);
    const daySales      = sales.filter((s) => s.date === selectedDate);

    line('RÉSUMÉ STOCK', 13, true);
    y += 2;
    line(`Nombre total d'articles    : ${inventory.length}`);
    line(`Articles en stock critique : ${criticalItems.length}`);
    line(`Articles en rupture        : ${outOfStock.length}`);
    line(`Valeur totale du stock     : ${fmtDt(stockValue)}`);
    sep();

    line(`CONSOMMÉS AUJOURD'HUI (${daySales.length} articles)`, 13, true);
    y += 2;
    if (daySales.length === 0) {
      line('Aucune vente enregistrée ce jour.', 10);
    } else {
      daySales.forEach((s, i) => {
        line(`${i + 1}. ${s.productName}  ×${s.quantity}  @  ${fmtDt(s.unitSellPrice)}  =  ${fmtDt(s.totalPrice)}`);
      });
    }
    sep();

    line('ÉTAT DU STOCK (TOUS LES ARTICLES)', 13, true);
    y += 2;
    const byCategory: Record<string, InventoryItem[]> = {};
    inventory.forEach((item) => {
      const cat = item.category?.trim() || 'Autre';
      if (!byCategory[cat]) byCategory[cat] = [];
      byCategory[cat].push(item);
    });
    Object.entries(byCategory).sort(([a], [b]) => a.localeCompare(b, 'fr')).forEach(([cat, items]) => {
      line(`[ ${cat.toUpperCase()} ]`, 11, true);
      items.forEach((item) => {
        const qty    = getQty(item);
        const min    = getMin(item);
        const val    = fmtDt((item.buyPrice || 0) * qty);
        const status = qty === 0 ? '⚠ RUPTURE' : qty <= min ? '⚠ CRITIQUE' : '✓ OK';
        line(`  • ${item.name}   Stock: ${qty}  Min: ${min}   Valeur: ${val}   ${status}`);
      });
      y += 1;
    });

    doc.save(`bilan-stock-${selectedDate}.pdf`);
  };

  // ── Excel export ──────────────────────────────────────────────────────────────

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    // Feuille 1 : Résumé
    const summaryRows: (string | number)[][] = [
      ['FLAMINGO COUCOU BEACH — BILAN JOURNALIER'],
      ['Date', format(date, 'dd/MM/yyyy', { locale: fr })],
      ['Généré le', format(new Date(), 'dd/MM/yyyy HH:mm', { locale: fr })],
      [],
      ['── REVENUS ──'],
      ['Revenus totaux NET (DT)', report.totalRevenue],
      ['  Tables payées (DT)', report.paidTablesRevenue],
      ['  Entrées walk-in (DT)', report.walkInEntryRevenue],
      [],
      ['── DÉPENSES ──'],
      ['Dépenses totales (DT)', report.totalExpenses],
      ['  Coût produits vendus (DT)', report.productCost],
      ["  Achats d'ingrédients (DT)", report.purchasesTotal],
      ...report.shopping.map(({ name, paid }) => [`    ${name} (DT)`, paid]),
      ['  Avances travailleurs (DT)', report.workerAdvancesTotal],
      ['  Paiements travailleurs (DT)', report.workerPaymentsTotal],
      [],
      ['── CHARGES DU JOUR ──'],
      ['Total charges (DT)', report.totalDailyCharges],
      ...report.dayCharges.map((c) => [`  ${c.objet} (${c.addedBy})`, c.montant]),
      [],
      ['── RÉSULTAT ──'],
      ['Bénéfice net (DT)', report.netProfit],
      [],
      ['── ACTIVITÉ ──'],
      ['Réservations du jour', report.totalReservationsCount],
      ['  Confirmées', report.confirmedCount],
      ['  Annulées', report.cancelledCount],
      ['Clients total', report.totalClients],
      ['Commandes tables', report.dayTableOrders.length],
      ['Ventes produits (unités)', report.totalProductUnitsSold],
      ['Valeur stock (DT)', report.stockValue],
      [],
      ['── POISSONS ──'],
      ['Total poissons sortis', report.totalFishSold],
      ...report.fishBreakdown.map(([name, qty]) => [`  ${name}`, qty]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), 'Résumé');

    // Feuille 2 : Réservations
    const resHeaders = ['Nom', 'Téléphone', 'Heure', 'Zone', 'N° Position', 'Adultes', 'Enfants', 'Total Pers.', 'Statut', 'Montant (DT)'];
    const resRows = report.dayReservations.map((r) => [
      `${r.firstName || ''} ${r.lastName || ''}`.trim(),
      r.phone || '',
      r.time || '',
      r.positionType || '',
      r.positionNumber || '',
      r.adults || 0,
      r.children || 0,
      (r.adults || 0) + (r.children || 0),
      r.status || '',
      reservationAmount(r) ?? 0,
    ]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([resHeaders, ...resRows]), 'Réservations');

    // Feuille 3 : Commandes & Factures
    const ordHeaders = ['Table', 'Client', 'Serveur', 'Article', 'Qté', 'Prix unit. (DT)', 'Total ligne (DT)', 'Remise %', 'Total facture (DT)', 'Statut', 'Source'];
    const ordRows: (string | number)[][] = [];
    report.dayTableOrders.forEach((order) => {
      const items   = order.items || [];
      const facture = order.grandTotal ?? order.total_price ?? 0;
      const discount = order.discountPercent ?? 0;
      if (items.length === 0) {
        ordRows.push([order.table_number, order.clientName || '—', order.server_name || '—', '(aucun article)', 0, 0, 0, discount, facture, order.status || '', order.source || 'table']);
      } else {
        items.forEach((item, idx) => {
          ordRows.push([
            order.table_number, order.clientName || '—', order.server_name || '—',
            item.name, item.quantity, item.unit_price, item.unit_price * item.quantity,
            idx === 0 ? discount : '', idx === 0 ? facture : '',
            order.status || '', order.source || 'table',
          ]);
        });
      }
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([ordHeaders, ...ordRows]), 'Commandes & Factures');

    // Feuille 4 : Mouvements travailleurs
    const finHeaders = ['Type', 'Travailleur', 'Montant (DT)', 'Motif / Méthode', 'Date'];
    const finRows: (string | number)[][] = [
      ...report.dayAdvances.map((a) => ['Avance', workerMap.get(a.workerId) || a.workerId, a.amount, a.reason || '', a.date]),
      ...report.dayPayments.map((p) => ['Paiement', workerMap.get(p.workerId) || p.workerId, p.amount, (p as any).method || '', p.date]),
      ...report.dayPenalties.map((p) => ['Pénalité', workerMap.get(p.workerId) || p.workerId, p.amount, p.reason || '', p.date]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([finHeaders, ...finRows]), 'Finances Travailleurs');

    // Feuille 5 : Ventes produits
    if (report.daySales.length > 0) {
      const saleHeaders = ['Produit', 'Quantité', 'Prix achat (DT)', 'Prix vente (DT)', 'Total coût (DT)', 'Total vente (DT)'];
      const saleRows = report.daySales.map((s) => [s.productName, s.quantity, s.unitBuyPrice, s.unitSellPrice, s.totalCost, s.totalPrice]);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([saleHeaders, ...saleRows]), 'Ventes Produits');
    }

    // Feuille 6 : Journal d'audit
    const auditHeaders = ['Heure', 'Utilisateur', 'Rôle', 'Action', 'Collection', 'Document ID', 'Détails', 'Plateforme'];
    const auditRows = [...auditLogs].reverse().map((log) => [
      fmtTs(log.timestamp),
      log.userName,
      log.userRole,
      log.action,
      log.collection,
      log.documentId || '',
      log.details ? JSON.stringify(log.details) : '',
      log.platform || '',
    ]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([auditHeaders, ...auditRows]), 'Journal Audit');

    // Feuille 7 : Charges du jour
    if (report.dayCharges.length > 0) {
      const chargeHeaders = ['Objet', 'Montant (DT)', 'Ajouté par', 'Date'];
      const chargeRows = report.dayCharges.map((c) => [c.objet, c.montant, c.addedBy, c.date]);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([chargeHeaders, ...chargeRows]), 'Charges du Jour');
    }

    const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `bilan-complet-${selectedDate}.xlsx`; a.click();
    URL.revokeObjectURL(url);
  };

  // ── UI ────────────────────────────────────────────────────────────────────────

  const dayTitle = capitalize(format(date, 'EEEE d MMMM yyyy', { locale: fr }));
  const loading = loadingOrders || loadingReservations;
  const paidOrders = report.dayTableOrders.filter((order) => order.status === 'paid').length;
  const unpaidOrders = report.dayTableOrders.length - paidOrders;

  const moves = [
    ...report.dayAdvances.map((a) => ({ ...a, label: 'Avance', variant: 'warning' as const, note: a.reason })),
    ...report.dayPayments.map((p) => ({ ...p, label: 'Salaire payé', variant: 'default' as const, note: METHOD[p.method ?? ''] ?? p.method })),
    ...report.dayPenalties.map((p) => ({ ...p, label: 'Pénalité', variant: 'destructive' as const, note: p.reason })),
  ];

  const downloads: { icon: LucideIcon; name: string; about: string; run: () => void }[] = [
    { icon: FileText, name: 'Bilan PDF', about: 'La journée complète', run: exportPdf },
    { icon: Table2, name: 'Tables PDF', about: 'Le détail de chaque table', run: exportCommandesDuJour },
    { icon: Package, name: 'Stock PDF', about: 'Quantités et ruptures', run: exportStockPdf },
    { icon: FileSpreadsheet, name: 'Excel', about: 'Tous les chiffres', run: exportExcel },
  ];

  return (
    <div className="stagger space-y-6">
      <PageHeader
        icon={FileBarChart}
        title="Bilan journalier"
        description={dayTitle}
        actions={
          <>
            {!isToday(date) && <Button variant="ghost" onClick={() => setDate(startOfToday())}>Aujourd'hui</Button>}
            <DayStepper date={date} onChange={setDate} className="max-sm:flex-1" />
            {canAddCharge && (
              <Button size="lg" className="px-5 text-sm" aria-label="Ajouter une charge" onClick={() => setCharge('new')}>
                <Plus aria-hidden="true" /><span className="sm:hidden">Charge</span><span className="max-sm:hidden">Ajouter une charge</span>
              </Button>
            )}
          </>
        }
      />

      <DayResult
        net={report.netProfit}
        loading={loading}
        parts={[
          {
            label: 'Revenus', sign: '', total: report.totalRevenue,
            lines: [
              { label: 'Tables payées', amount: report.paidTablesRevenue },
              ...(report.walkInEntryRevenue > 0 ? [{ label: 'Entrées sans réservation', amount: report.walkInEntryRevenue }] : []),
            ],
          },
          {
            label: 'Dépenses', sign: '−', total: report.totalExpenses,
            lines: [
              { label: "Prix d'achat des produits vendus", amount: report.productCost },
              ...report.shopping.map(({ name, paid }) => ({ label: `Achats ${name}`, amount: paid })),
              { label: 'Avances aux travailleurs', amount: report.workerAdvancesTotal },
              { label: 'Salaires payés', amount: report.workerPaymentsTotal },
            ],
          },
          {
            label: 'Charges du jour', sign: '−', total: report.totalDailyCharges,
            lines: report.dayCharges.slice(0, 3).map((c) => ({ label: c.objet, amount: c.montant })),
          },
        ]}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard
          label="Réservations" icon={CalendarDays} loading={loading} value={report.totalReservationsCount}
          hint={`${plural(report.confirmedCount, 'arrivée')}, ${plural(report.cancelledCount, 'annulée')}`}
        />
        <KpiCard label="Clients arrivés" icon={Users} tone="success" loading={loading} value={report.totalClients} hint="Adultes et enfants" />
        <KpiCard
          label="Tables payées" icon={UtensilsCrossed} tone="brand" loading={loading} value={paidOrders}
          hint={unpaidOrders > 0 ? `${unpaidOrders} encore à payer` : 'Rien à encaisser'}
        />
        <KpiCard label="Poissons sortis" icon={Fish} loading={loading} value={report.totalFishSold} hint={report.totalFishSold > 1 ? 'portions' : 'portion'} />
      </div>

      {report.shopping.length > 0 && (
        <Panel title="Achats du jour" description={`${dt(report.purchasesTotal)} en tout`} bodyClassName="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {report.shopping.map(({ id, name, about, paid, items }) => (
            <section key={id} aria-label={`Achats ${name}`} className="rounded-2xl bg-muted/60 p-4">
              <h3 className="font-heading text-base font-bold text-foreground">{name} <span className="font-sans text-xs font-medium text-muted-foreground">{about}</span></h3>
              <p className="mt-1 font-heading text-2xl font-bold tabular-nums text-foreground">{dt(paid)}</p>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {items.map((item) => <li key={item.name} className="flex justify-between gap-3"><span className="min-w-0 truncate">{item.name}</span><span className="shrink-0 font-medium tabular-nums">{quantityText(item.quantity, item.unit)}</span></li>)}
              </ul>
            </section>
          ))}
        </Panel>
      )}

      <Panel title="Télécharger" bodyClassName="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {downloads.map(({ icon: Icon, name, about, run }) => (
          <button key={name} type="button" onClick={run} className="panel-link group flex flex-col items-start gap-3 p-4 text-left sm:flex-row sm:items-center">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-ink transition-transform duration-300 ease-spring group-hover:-rotate-6 group-hover:scale-110" aria-hidden="true">
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{name}</span>
              <span className="block text-xs text-muted-foreground sm:text-sm">{about}</span>
            </span>
          </button>
        ))}
      </Panel>

      <Fold icon={CalendarDays} title="Réservations" count={report.dayReservations.length}>
        {report.dayReservations.length === 0 ? (
          <EmptyState compact title="Aucune réservation ce jour-là" />
        ) : (
          <ul className="divide-y divide-border/70">
            {[...report.dayReservations].sort((a, b) => (a.time || '').localeCompare(b.time || '')).map((r) => {
              const status = RESERVATION[r.status] ?? { label: r.status, variant: 'secondary' as const };
              const place = `${r.positionType || ''}${r.positionNumber ? ` ${r.positionNumber}` : ''}`.trim();
              const people = [plural(r.adults || 0, 'adulte'), r.children > 0 && plural(r.children, 'enfant')].filter(Boolean).join(', ');
              const amount = reservationAmount(r);
              return (
                <li key={r.id} className="flex items-start justify-between gap-4 px-5 py-3.5 sm:items-center sm:px-6">
                  <div className="min-w-0 flex-1 sm:grid sm:grid-cols-2 sm:items-center sm:gap-6">
                    <div className="min-w-0">
                      <p className="font-semibold">{`${r.firstName || ''} ${r.lastName || ''}`.trim() || 'Sans nom'}</p>
                      {r.phone && <p className="text-sm tabular-nums text-muted-foreground">{r.phone}</p>}
                    </div>
                    <p className="text-sm text-muted-foreground">{[r.time, place, people].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row-reverse sm:items-center sm:gap-4">
                    <p className="font-semibold tabular-nums sm:w-28 sm:text-right">{amount === null ? '' : dt(amount)}</p>
                    <Badge variant={status.variant}>{status.label}</Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Fold>

      <Fold icon={Receipt} title="Commandes et factures" count={report.dayTableOrders.length}>
        {report.dayTableOrders.length === 0 ? (
          <EmptyState compact title="Aucune commande ce jour-là" />
        ) : (
          <div className="grid items-start gap-4 p-5 sm:grid-cols-2 sm:p-6 xl:grid-cols-3">
            {report.dayTableOrders.map((order) => {
              const paid = order.status === 'paid';
              const about = [order.clientName, order.server_name && `servi par ${order.server_name}`].filter(Boolean).join(', ');
              return (
                <article key={order.id} className="rounded-2xl border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold leading-tight">{/^\d+$/.test(String(order.table_number)) ? `Table ${order.table_number}` : order.table_number}</h3>
                      {about && <p className="mt-0.5 text-sm text-muted-foreground">{capitalize(about)}</p>}
                    </div>
                    <Badge variant={paid ? 'success' : 'warning'}>{paid ? 'Payée' : 'À payer'}</Badge>
                  </div>
                  <ul className="my-3 space-y-1.5 border-y border-dashed border-border py-3 text-sm">
                    {(order.items || []).length === 0 && <li className="text-muted-foreground">Aucun article</li>}
                    {(order.items || []).map((item, i) => (
                      <li key={i} className="flex justify-between gap-3">
                        <span className="min-w-0">{item.quantity} × {item.name}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{dt(item.unit_price * item.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-end justify-between gap-3">
                    <p className="text-sm text-muted-foreground">
                      {paid ? 'Total payé' : 'Total'}
                      {order.discountPercent ? <span className="block font-semibold text-warning-ink">Remise {order.discountPercent} %</span> : null}
                    </p>
                    <p className="font-heading text-xl font-bold tabular-nums">{dt(order.grandTotal ?? order.total_price ?? 0)}</p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Fold>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Fold icon={Wallet} title="Charges du jour" count={report.dayCharges.length}>
          {report.dayCharges.length === 0 ? (
            <EmptyState
              compact
              title="Aucune charge ce jour-là"
              action={canAddCharge && <Button variant="tertiary" onClick={() => setCharge('new')}><Plus aria-hidden="true" />Ajouter une charge</Button>}
            />
          ) : (
            <ul className="divide-y divide-border/70">
              {report.dayCharges.map((c) => {
                const added = tsToDate(c.createdAt)?.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                const about = [added && `à ${added}`, c.addedBy && `par ${c.addedBy}`].filter(Boolean).join(' ');
                return (
                  <li key={c.id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{c.objet}</p>
                      {about && <p className="text-sm text-muted-foreground">Ajoutée {about}</p>}
                    </div>
                    <p className="shrink-0 font-semibold tabular-nums">{dt(c.montant)}</p>
                    {canAddCharge && <Button variant="ghost" size="icon" aria-label={`Modifier ${c.objet}`} onClick={() => setCharge(c)}><Pencil aria-hidden="true" /></Button>}
                  </li>
                );
              })}
            </ul>
          )}
        </Fold>

        <Fold icon={Fish} title="Poissons sortis" count={report.totalFishSold}>
          {report.fishBreakdown.length === 0 ? (
            <EmptyState compact title="Aucun poisson commandé ce jour-là" />
          ) : (
            <ul className="divide-y divide-border/70">
              {report.fishBreakdown.map(([name, qty]) => (
                <li key={name} className="flex items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
                  <span className="min-w-0 font-semibold">{name}</span>
                  <Badge>{plural(qty, 'portion')}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Fold>
      </div>

      <Fold icon={Users} title="Argent des travailleurs" count={moves.length}>
        {moves.length === 0 ? (
          <EmptyState compact title="Ni avance, ni salaire, ni pénalité ce jour-là" />
        ) : (
          <ul className="divide-y divide-border/70">
            {moves.map((move) => (
              <li key={`${move.label}-${move.id}`} className="flex items-center gap-4 px-5 py-3.5 sm:px-6">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{workerMap.get(move.workerId) || 'Travailleur supprimé'}</p>
                  {move.note && <p className="text-sm text-muted-foreground">{move.note}</p>}
                </div>
                <Badge variant={move.variant}>{move.label}</Badge>
                <p className="w-24 shrink-0 text-right font-semibold tabular-nums sm:w-28">{dt(move.amount)}</p>
              </li>
            ))}
          </ul>
        )}
      </Fold>

      <Fold icon={ClipboardList} title="Journal de la journée" count={auditLogs.length} defaultOpen={false}>
        {auditLogs.length === 0 ? (
          <EmptyState compact title="Aucune action enregistrée ce jour-là" />
        ) : (
          <AuditEntries entries={auditLogs} nameOf={(id) => workerMap.get(id)} />
        )}
      </Fold>

      {charge && (
        <ChargeDialog
          charge={charge === 'new' ? null : charge}
          day={format(date, 'd MMMM', { locale: fr })}
          onSave={saveCharge}
          onClose={() => setCharge(null)}
        />
      )}
    </div>
  );
}
