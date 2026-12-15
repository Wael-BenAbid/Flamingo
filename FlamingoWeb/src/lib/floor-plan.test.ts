import { describe, expect, it } from 'vitest';
import { moveTable, PLAN_COLUMNS, planRows, resolveLayout, sameLayout } from './floor-plan';

const cells = (layout: ReturnType<typeof resolveLayout>) => Object.values(layout).map((c) => `${c.col}:${c.row}`);

describe('floor plan', () => {
  it('places every table in its own cell, for small and large areas', () => {
    for (const count of [0, 1, 6, 12, 60, 120]) {
      const layout = resolveLayout(count);
      expect(Object.keys(layout)).toHaveLength(count);
      expect(new Set(cells(layout)).size).toBe(count);
    }
  });

  it('keeps saved cells and adds new tables without moving the others', () => {
    const saved = { 1: { col: 5, row: 2 }, 2: { col: 0, row: 0 } };
    const layout = resolveLayout(4, saved);
    expect(layout[1]).toEqual({ col: 5, row: 2 });
    expect(layout[2]).toEqual({ col: 0, row: 0 });
    expect(new Set(cells(layout)).size).toBe(4);
  });

  it('drops tables that no longer exist and repairs invalid or duplicate cells', () => {
    const layout = resolveLayout(3, { 1: { col: 1, row: 1 }, 2: { col: 1, row: 1 }, 3: { col: PLAN_COLUMNS, row: 0 }, 9: { col: 0, row: 0 } });
    expect(Object.keys(layout)).toEqual(['1', '2', '3']);
    expect(new Set(cells(layout)).size).toBe(3);
    expect(resolveLayout(2, 'nonsense')).toEqual(resolveLayout(2));
  });

  it('moves to a free cell, swaps on an occupied one and ignores the outside', () => {
    const layout = { 1: { col: 0, row: 0 }, 2: { col: 2, row: 0 } };
    expect(moveTable(layout, '1', { col: 4, row: 1 })[1]).toEqual({ col: 4, row: 1 });
    expect(moveTable(layout, '1', { col: 2, row: 0 })).toEqual({ 1: { col: 2, row: 0 }, 2: { col: 0, row: 0 } });
    expect(moveTable(layout, '1', { col: -1, row: 0 })).toBe(layout);
  });

  it('always offers a spare row while editing', () => {
    expect(planRows({ 1: { col: 0, row: 4 } }, true)).toBe(6);
    expect(planRows({ 1: { col: 0, row: 4 } })).toBe(5);
    expect(sameLayout(resolveLayout(5), resolveLayout(5))).toBe(true);
  });
});
