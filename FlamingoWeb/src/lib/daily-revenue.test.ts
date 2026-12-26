import { describe, expect, it } from 'vitest';
import { dailyRevenue } from './daily-revenue';

// Same cases as FlamingoAndroid DailyRevenueTest.kt
describe('dailyRevenue', () => {
  const orders = [
    { table: 'Transat 1', total: 58 },
    { table: 'Transat 1', total: 40 },
    { table: 'Cabane 2', total: 66 },
    { table: 'Table 9', total: 90 },
  ];

  it('counts every payment, even two on the same table', () => {
    expect(dailyRevenue(orders.slice(0, 3), []).total).toBe(164);
  });

  it('does not count a walk-in entry twice', () => {
    expect(dailyRevenue(orders, [{ table: 'table 9 ', amount: 60 }])).toEqual({ tables: 254, separateEntries: 0, total: 254 });
  });

  it('still counts an entry that has no paid order', () => {
    expect(dailyRevenue(orders, [{ table: 'Table 3', amount: 60 }]).total).toBe(314);
  });

  it('drops the entry of a cancelled payment', () => {
    expect(dailyRevenue([], [{ table: 'Table 9', amount: 60 }], ['table 9']).total).toBe(0);
    expect(dailyRevenue(orders, [{ table: 'Table 3', amount: 60 }], ['Table 5']).total).toBe(314);
  });

  it('handles an empty day', () => {
    expect(dailyRevenue([], []).total).toBe(0);
  });
});
