import { format, subMonths } from 'date-fns';
import { fr } from 'date-fns/locale';
import { AttendanceRecord } from '../types/workers';

export const calculateGrossSalary = (daysWorked: number, dailyWage: number) => {
  return daysWorked * dailyWage;
};

export const calculateNetSalary = (grossSalary: number, advances: number, penalties: number) => {
  return Math.max(0, grossSalary - (advances + penalties));
};

export const calculateRemainingSalary = (grossSalary: number, advances: number, penalties: number, paid: number) => {
  const net = calculateNetSalary(grossSalary, advances, penalties);
  return Math.max(0, net - paid);
};

export const formatCurrency = (amount: number) => {
  return `${amount.toLocaleString('fr-TN')} DT`;
};

export const formatDate = (date: Date | string) => {
  const d = typeof date === 'string' ? new Date(date) : date;
  return format(d, 'PP', { locale: fr });
};

export const getCurrentMonth = () => {
  return format(new Date(), 'yyyy-MM');
};

export const getLast12Months = () => {
  const months = [];
  for (let i = 0; i < 12; i++) {
    months.push(format(subMonths(new Date(), i), 'yyyy-MM'));
  }
  return months;
};

/** A dated amount of an employee: advance, penalty or salary payment. */
export interface SalaryMovement {
  workerId: string;
  amount: number;
  date: string;
  month?: string;
}

/**
 * Month an amount counts for. December's salary paid on January 2 carries
 * `month: "2026-12"`; older records have no month and use their date.
 * Keep in sync with Android (util/MonthlySalary.kt).
 */
export const salaryMonthOf = (movement: Pick<SalaryMovement, 'date' | 'month'>) =>
  movement.month || (movement.date || '').slice(0, 7);

export const countDaysWorked = (days: Record<string, string>) =>
  Object.values(days).reduce((sum, status) => {
    if (status === 'present') return sum + 1;
    if (status === 'half') return sum + 0.5;
    return sum;
  }, 0);

const roundDT = (value: number) => Math.round(value * 1000) / 1000;

export const sumMovements = (movements: Pick<SalaryMovement, 'amount'>[]) =>
  roundDT(movements.reduce((sum, movement) => sum + (Number(movement.amount) || 0), 0));

/** Salary of one employee for one month. */
export const monthlySalary = (
  days: Record<string, string>,
  dailyWage: number,
  totals: { advances: number; penalties: number; paid: number }
) => {
  const daysWorked = countDaysWorked(days);
  const gross = roundDT(calculateGrossSalary(daysWorked, dailyWage));
  const { advances, penalties, paid } = totals;
  return {
    daysWorked,
    gross,
    ...totals,
    net: roundDT(calculateNetSalary(gross, advances, penalties)),
    remaining: roundDT(calculateRemainingSalary(gross, advances, penalties, paid)),
    overpaid: roundDT(Math.max(0, advances + penalties + paid - gross)),
  };
};

export const calculateAbsentStreak = (attendance: AttendanceRecord[]) => {
  const sorted = [...attendance].sort((a, b) => b.timestamp - a.timestamp);
  let streak = 0;
  for (const record of sorted) {
    if (record.status === 'absent') {
      streak++;
    } else if (record.status === 'present' || record.status === 'half') {
      break;
    }
  }
  return streak;
};

export const shouldTriggerAlert = (
  absentStreak: number,
  totalEarned: number,
  totalAdvances: number,
  penaltyCount: number
) => {
  const alerts: string[] = [];
  if (absentStreak >= 3) alerts.push(`Absent depuis ${absentStreak} jours consécutifs.`);
  if (totalAdvances > totalEarned * 0.5) alerts.push("Les avances dépassent 50% du salaire gagné.");
  if (penaltyCount >= 5) alerts.push("Nombre élevé de pénalités ce mois-ci.");
  return alerts;
};

export const generatePaySlip = (workerName: string, summary: any) => {
  // Mock function for now, actual implementation would likely generate a PDF or a printable HTML
  console.log(`Generating pay slip for ${workerName}`, summary);
};

export const calculateWorkerStats = (attendance: AttendanceRecord[]) => {
  const total = attendance.length;
  if (total === 0) return { presenceRate: 0, absenceRate: 0 };
  const present = attendance.filter(a => a.status === 'present' || a.status === 'half').length;
  return {
    presenceRate: Math.round((present / total) * 100),
    absenceRate: Math.round(((total - present) / total) * 100)
  };
};
