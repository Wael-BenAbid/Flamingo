import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { moveTable, PLAN_COLUMNS, planRows, type PlanCell, type PlanLayout } from '@/lib/floor-plan';
import { TABLE_STATUS, type OrderTableStatus } from './table-status';

function Chairs({ className }: { className: string }) {
  return (
    <>
      {['left-[6%]', 'right-[6%]'].map((side) => (
        <span key={side} className={cn('absolute inset-y-[16%] flex w-[13%] flex-col gap-[10%]', side)} aria-hidden="true">
          <span className={cn('flex-1 rounded-[3px]', className)} />
          <span className={cn('flex-1 rounded-[3px]', className)} />
        </span>
      ))}
    </>
  );
}

function PlanGrid({ rows, children, gridRef }: { rows: number; children: ReactNode; gridRef?: React.Ref<HTMLDivElement> }) {
  return (
    <div
      ref={gridRef}
      className="grid gap-1 rounded-2xl bg-secondary/70 p-2"
      style={{ gridTemplateColumns: `repeat(${PLAN_COLUMNS}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(56px, auto))` }}
    >
      {children}
    </div>
  );
}

const cellStyle = ({ col, row }: PlanCell) => ({ gridColumn: col + 1, gridRow: row + 1 });

/** Read-only plan: tap a table to choose it. */
export function FloorPlan({
  area,
  layout,
  selected,
  statusOf,
  onSelect,
}: {
  area: string;
  layout: PlanLayout;
  selected: string | null;
  statusOf: (label: string) => OrderTableStatus;
  onSelect: (label: string) => void;
}) {
  return (
    <div role="group" aria-label={`Plan ${area}`}>
      <PlanGrid rows={planRows(layout)}>
        {Object.entries(layout).map(([number, cell]) => {
          const label = `${area} ${number}`;
          const meta = TABLE_STATUS[statusOf(label)];
          const active = selected === label;
          return (
            <button
              key={number}
              type="button"
              style={cellStyle(cell)}
              onClick={() => onSelect(label)}
              aria-pressed={active}
              aria-label={`${label}, ${meta.label.toLowerCase()}`}
              className="relative min-h-[56px] rounded-lg outline-none transition-transform duration-200 ease-spring hover:scale-[1.04] focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
            >
              <Chairs className={active ? 'bg-primary/50' : meta.chair} />
              <span
                className={cn(
                  'absolute inset-y-[6%] left-[22%] right-[22%] grid place-items-center rounded-lg border font-heading text-base font-bold transition duration-200',
                  active ? 'scale-105 border-primary bg-primary text-white shadow-glow' : cn(meta.tile, meta.text),
                )}
              >
                {number}
              </span>
            </button>
          );
        })}
      </PlanGrid>
    </div>
  );
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Editable plan: drag a table, tap it then a cell, or use the arrow keys. */
export function FloorPlanEditor({
  area,
  layout,
  onChange,
}: {
  area: string;
  layout: PlanLayout;
  onChange: (layout: PlanLayout) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ table: string; x: number; y: number; moved: boolean } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [offset, setOffset] = useState<{ table: string; x: number; y: number } | null>(null);
  const rows = planRows(layout, true);

  const cellAt = (x: number, y: number): PlanCell | null => {
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect || x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return null;
    return {
      col: Math.floor(((x - rect.left) / rect.width) * PLAN_COLUMNS),
      row: Math.floor(((y - rect.top) / rect.height) * rows),
    };
  };

  const endDrag = (event: PointerEvent<HTMLButtonElement>, drop: boolean) => {
    const current = drag.current;
    drag.current = null;
    setOffset(null);
    if (!current || !drop) return;
    if (current.moved) {
      const target = cellAt(event.clientX, event.clientY);
      if (target) onChange(moveTable(layout, current.table, target));
      setPicked(null);
    } else if (picked && picked !== current.table) {
      onChange(moveTable(layout, picked, layout[current.table]));
      setPicked(null);
    } else {
      setPicked(picked === current.table ? null : current.table);
    }
  };

  const onKeyDown = (event: KeyboardEvent, table: string) => {
    const arrow = ARROWS[event.key];
    if (arrow) {
      event.preventDefault();
      const { col, row } = layout[table];
      const target = { col: col + arrow[0], row: row + arrow[1] };
      if (target.row < rows) onChange(moveTable(layout, table, target));
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setPicked(picked === table ? null : table);
    } else if (event.key === 'Escape') {
      setPicked(null);
    }
  };

  const occupied = new Set(Object.values(layout).map(({ col, row }) => `${col}:${row}`));

  return (
    <div role="group" aria-label={`Modifier le plan ${area}`}>
      <PlanGrid rows={rows} gridRef={gridRef}>
        {Array.from({ length: rows * PLAN_COLUMNS }, (_, i) => ({ col: i % PLAN_COLUMNS, row: Math.floor(i / PLAN_COLUMNS) }))
          .filter(({ col, row }) => !occupied.has(`${col}:${row}`))
          .map((cell) => (
            <button
              key={`${cell.col}:${cell.row}`}
              type="button"
              style={cellStyle(cell)}
              disabled={!picked}
              onClick={() => {
                if (!picked) return;
                onChange(moveTable(layout, picked, cell));
                setPicked(null);
              }}
              aria-label={`Placer ici : rangée ${cell.row + 1}, colonne ${cell.col + 1}`}
              className={cn('rounded-lg border border-dashed', picked ? 'border-primary/60 bg-primary-soft/60 hover:bg-primary-soft' : 'border-foreground/15')}
            />
          ))}
        {Object.entries(layout).map(([number, cell]) => {
          const active = picked === number;
          const moving = offset?.table === number;
          return (
            <button
              key={number}
              type="button"
              style={{ ...cellStyle(cell), transform: moving ? `translate(${offset.x}px, ${offset.y}px)` : undefined }}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                drag.current = { table: number, x: event.clientX, y: event.clientY, moved: false };
              }}
              onPointerMove={(event) => {
                const current = drag.current;
                if (!current) return;
                const x = event.clientX - current.x;
                const y = event.clientY - current.y;
                if (!current.moved && Math.hypot(x, y) < 6) return;
                current.moved = true;
                setOffset({ table: number, x, y });
              }}
              onPointerUp={(event) => endDrag(event, true)}
              onPointerCancel={(event) => endDrag(event, false)}
              onKeyDown={(event) => onKeyDown(event, number)}
              aria-pressed={active}
              aria-label={`${area} ${number}, rangée ${cell.row + 1}, colonne ${cell.col + 1}`}
              className={cn(
                'relative min-h-[56px] cursor-grab touch-none select-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring',
                moving && 'z-10 cursor-grabbing opacity-90',
              )}
            >
              <Chairs className={active ? 'bg-primary/50' : 'bg-foreground/20'} />
              <span
                className={cn(
                  'absolute inset-y-[6%] left-[22%] right-[22%] grid place-items-center rounded-lg border font-heading text-base font-bold',
                  active ? 'border-primary bg-primary text-white' : 'border-foreground/20 bg-card text-foreground',
                )}
              >
                {number}
              </span>
            </button>
          );
        })}
      </PlanGrid>
    </div>
  );
}
