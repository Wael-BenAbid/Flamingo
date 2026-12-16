import { describe, expect, it } from 'vitest';
import { monthlySalary, salaryMonthOf, sumMovements } from './salaryCalculations';

// Same cases as Android (MonthlySalaryTest.kt).
describe('monthlySalary', () => {
  const days = { '01': 'present', '02': 'present', '03': 'half', '04': 'absent', '05': 'off' };

  it('subtracts only the amounts of the month', () => {
    const salary = monthlySalary(days, 40, { advances: 30, penalties: 10, paid: 20 });
    expect(salary).toMatchObject({ daysWorked: 2.5, gross: 100, net: 60, remaining: 40, overpaid: 0 });
  });

  it('starts a new month at zero', () => {
    expect(monthlySalary({}, 40, { advances: 0, penalties: 0, paid: 0 }))
      .toMatchObject({ gross: 0, remaining: 0, overpaid: 0 });
  });

  it('reports what was given beyond the salary', () => {
    expect(monthlySalary({ '01': 'present' }, 40, { advances: 50, penalties: 0, paid: 0 }))
      .toMatchObject({ net: 0, remaining: 0, overpaid: 10 });
  });
});

describe('salaryMonthOf', () => {
  it('uses the chosen month for a salary paid later', () => {
    expect(salaryMonthOf({ date: '2027-01-02', month: '2026-12' })).toBe('2026-12');
  });

  it('uses the date of older records', () => {
    expect(salaryMonthOf({ date: '2026-12-15' })).toBe('2026-12');
  });
});

describe('sumMovements', () => {
  it('adds without floating point noise', () => {
    expect(sumMovements([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3);
  });
});
