/**
 * Floor plan of one area ("Transat", "Cabane"…).
 *
 * Stored on the position document as `layout: { "1": { col, row }, … }`, keyed
 * by table number. Cells rather than free coordinates: tables can never
 * overlap and the plan keeps its shape from phone to desktop.
 */
export const PLAN_COLUMNS = 6;
const PLAN_MIN_ROWS = 3;
const PLAN_MAX_ROWS = 40;

export interface PlanCell {
  col: number;
  row: number;
}

export type PlanLayout = Record<string, PlanCell>;

const cellKey = ({ col, row }: PlanCell) => `${col}:${row}`;

function isCell(value: unknown): value is PlanCell {
  const cell = value as PlanCell | null;
  return (
    !!cell &&
    Number.isInteger(cell.col) && cell.col >= 0 && cell.col < PLAN_COLUMNS &&
    Number.isInteger(cell.row) && cell.row >= 0 && cell.row < PLAN_MAX_ROWS
  );
}

/** A cell for every table 1…count: the saved one when valid, else the next free one. */
export function resolveLayout(count: number, saved?: unknown): PlanLayout {
  const source = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  const layout: PlanLayout = {};
  const taken = new Set<string>();

  for (let n = 1; n <= count; n += 1) {
    const cell = source[String(n)];
    if (isCell(cell) && !taken.has(cellKey(cell))) {
      layout[n] = { col: cell.col, row: cell.row };
      taken.add(cellKey(cell));
    }
  }

  // Every other column first, so a new plan has aisles; then any gap.
  const free: PlanCell[] = [];
  const rows = Math.ceil(count / PLAN_COLUMNS) * 2 + PLAN_MIN_ROWS;
  for (const step of [0, 1]) {
    for (let row = 0; row < rows; row += 1) {
      for (let col = step; col < PLAN_COLUMNS; col += 2) free.push({ col, row });
    }
  }
  let next = 0;
  for (let n = 1; n <= count; n += 1) {
    if (layout[n]) continue;
    while (next < free.length && taken.has(cellKey(free[next]))) next += 1;
    if (next >= free.length) break;
    layout[n] = free[next];
    taken.add(cellKey(free[next]));
  }
  return layout;
}

/** Moves a table; if the target cell is occupied the two tables swap. */
export function moveTable(layout: PlanLayout, table: string, target: PlanCell): PlanLayout {
  const from = layout[table];
  if (!from || !isCell(target) || cellKey(from) === cellKey(target)) return layout;
  const other = Object.keys(layout).find((n) => n !== table && cellKey(layout[n]) === cellKey(target));
  return { ...layout, [table]: { ...target }, ...(other ? { [other]: { ...from } } : {}) };
}

/** Rows to draw; while editing, one spare row is always available below. */
export function planRows(layout: PlanLayout, editing = false): number {
  const used = Object.values(layout).reduce((max, cell) => Math.max(max, cell.row + 1), 0);
  return Math.min(PLAN_MAX_ROWS, editing ? Math.max(PLAN_MIN_ROWS, used + 1) : Math.max(1, used));
}

export function sameLayout(a: PlanLayout, b: PlanLayout): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((n) => b[n] && cellKey(a[n]) === cellKey(b[n]));
}
