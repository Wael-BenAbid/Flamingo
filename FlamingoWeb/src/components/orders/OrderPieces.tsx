import { CakeSlice, CupSoda, Minus, Plus, Salad, Sparkles, Utensils, type LucideIcon } from 'lucide-react';
import { PriceText } from '@/components/ui/price-text';
import { cn } from '@/lib/utils';

export type OrderTableStatus = 'free' | 'occupied' | 'to-pay' | 'reserved' | 'cleaning';

const TABLE_STATUS: Record<OrderTableStatus, { label: string; tile: string; text: string }> = {
  free: { label: 'Libre', tile: 'border-success/25 bg-success-soft hover:border-success', text: 'text-success-ink' },
  occupied: { label: 'Occupée', tile: 'border-navy/15 bg-navy-soft hover:border-navy/50', text: 'text-navy' },
  reserved: { label: 'Réservée', tile: 'border-coral/40 bg-coral-soft hover:border-coral', text: 'text-coral-ink' },
  'to-pay': { label: 'À payer', tile: 'border-warning/30 bg-warning-soft hover:border-warning', text: 'text-warning-ink' },
  cleaning: { label: 'Nettoyage', tile: 'border-border bg-muted hover:border-foreground/30', text: 'text-muted-foreground' },
};

/** Table with two chairs; drawn here because the icon set has no equivalent. */
function TableGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M9 7h14M16 7v10M12.5 17h7M3 4v7h4.5v6M3 11v6M29 4v7h-4.5v6M29 11v6" />
    </svg>
  );
}

export function TableTile({
  number,
  label,
  status,
  selected,
  guests,
  onSelect,
}: {
  number: string | number;
  label: string;
  status: OrderTableStatus;
  selected: boolean;
  guests?: { adults: number; children: number };
  onSelect: () => void;
}) {
  const meta = TABLE_STATUS[status];
  const people = guests ? `${guests.adults} ad.${guests.children > 0 ? ` ${guests.children} enf.` : ''}` : null;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${label}, ${meta.label.toLowerCase()}${guests ? `, ${guests.adults} adultes et ${guests.children} enfants` : ''}`}
      className={cn(
        'flex min-h-[84px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-2.5 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        selected ? 'border-navy bg-navy text-white' : cn(meta.tile, 'text-navy'),
      )}
    >
      <span className="text-base font-bold leading-tight tabular-nums">{number}</span>
      <TableGlyph className="h-4 w-7" />
      <span className={cn('text-sm font-semibold leading-tight', selected ? 'text-white' : meta.text)}>{selected ? 'Choisie' : meta.label}</span>
      {people && <span className={cn('text-xs leading-tight', selected ? 'text-white/80' : 'text-muted-foreground')}>{people}</span>}
    </button>
  );
}

/** Menu items have no photo in the database, so the category picks an icon. */
function categoryIcon(category: string): LucideIcon {
  const name = category.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/boisson|jus|cafe|the\b|eau|cocktail|bar/.test(name)) return CupSoda;
  if (/dessert|glace|gateau|patisserie|sucre/.test(name)) return CakeSlice;
  if (/entree|salade|starter/.test(name)) return Salad;
  if (/extra|activite|balade|mer|loisir/.test(name)) return Sparkles;
  return Utensils;
}

export function MenuItemCard({
  name,
  price,
  category,
  available,
  quantity,
  note,
  onChange,
}: {
  name: string;
  price: number;
  category: string;
  available: boolean;
  quantity: number;
  note?: string;
  onChange: (delta: number) => void;
}) {
  const Icon = categoryIcon(category);
  return (
    <article
      className={cn(
        'flex gap-3 rounded-xl border bg-card p-2.5 transition-colors',
        quantity > 0 ? 'border-coral-strong' : 'border-border',
        !available && 'border-dashed bg-secondary/40',
      )}
    >
      <div
        className={cn(
          'grid w-[76px] shrink-0 place-items-center rounded-lg',
          available ? 'bg-coral-soft text-coral-ink' : 'bg-muted text-muted-foreground',
        )}
        aria-hidden="true"
      >
        <Icon className="h-8 w-8" strokeWidth={1.5} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div className="min-w-0">
          <h4 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{name}</h4>
          <div className="mt-0.5">
            {available ? (
              <PriceText amount={price} size="small" />
            ) : (
              <span className="text-sm font-medium text-muted-foreground">Indisponible</span>
            )}
          </div>
          {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
        </div>
        <div className="flex items-center self-end rounded-lg border border-border bg-card p-0.5">
          <button
            type="button"
            onClick={() => onChange(-1)}
            disabled={quantity <= 0}
            className="grid h-10 w-10 place-items-center rounded-md text-navy transition-colors hover:bg-muted disabled:text-muted-foreground/50 disabled:hover:bg-transparent"
            aria-label={`Diminuer la quantité de ${name}`}
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-[2rem] text-center text-sm font-bold tabular-nums" aria-live="polite">{quantity}</span>
          <button
            type="button"
            onClick={() => onChange(1)}
            disabled={!available}
            className="grid h-10 w-10 place-items-center rounded-md bg-navy text-white transition-colors hover:bg-navy-light disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            aria-label={`Augmenter la quantité de ${name}`}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

/** Quiet palm leaf used once, behind the page title. */
export function PalmLeaf({ className }: { className?: string }) {
  const leaves = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    const x = 20 + t * 150;
    const y = 130 - t * 95;
    const len = 62 * Math.sin(Math.PI * (0.18 + t * 0.72)) + 12;
    return { x, y, len, angle: -32 };
  });
  return (
    <svg viewBox="0 0 220 160" className={className} aria-hidden="true">
      <path d="M8 140C60 112 120 74 186 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      {leaves.map(({ x, y, len, angle }, i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${angle})`} fill="currentColor">
          <path d={`M0 0Q${len * 0.55} ${-len * 0.42} ${len} ${-len * 0.62}Q${len * 0.5} ${-len * 0.14} 0 0`} />
          <path d={`M0 0Q${len * 0.55} ${len * 0.42} ${len} ${len * 0.62}Q${len * 0.5} ${len * 0.14} 0 0`} />
        </g>
      ))}
    </svg>
  );
}
