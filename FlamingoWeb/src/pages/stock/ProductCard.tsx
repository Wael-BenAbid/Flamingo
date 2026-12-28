import { forwardRef } from 'react';
import { Link2, PencilLine, ShoppingCart, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Counter } from '@/components/ui/counter';
import { Meter } from '@/components/ui/meter';
import { StatusBadge } from '@/components/ui/status-badge';
import { stockLevel } from '@/lib/alerts';
import { dtText } from '@/lib/money';
import { categoryOf, productName, stockState, type Product } from '@/lib/stock';

const TONES = { ok: 'bg-success', low: 'bg-warning', critical: 'bg-error' };

interface ProductCardProps {
  product: Product;
  photo?: string;
  /** Where several categories are mixed. */
  showCategory: boolean;
  onMove: (by: number) => void;
  onSell: () => void;
  onEdit: () => void;
  /** Missing for those who may not delete. */
  onDelete?: () => void;
}

export const ProductCard = forwardRef<HTMLLIElement, ProductCardProps>(function ProductCard(
  { product, photo, showCategory, onMove, onSell, onEdit, onDelete }, ref,
) {
  const { left, minimum } = stockLevel(product);
  const state = stockState(product);
  const name = productName(product);
  const full = Math.max(minimum * 3, left, 1);

  return (
    <motion.li
      ref={ref}
      layout="position"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
      className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-4"
    >
      <div className="flex items-start justify-between gap-2">
        {photo && <img src={photo} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-heading text-lg font-semibold leading-snug">{name}</h3>
          <p className="text-sm text-muted-foreground">
            {showCategory && `${categoryOf(product)}, `}{product.sellPrice ? dtText(product.sellPrice) : 'pas en vente'}
          </p>
        </div>
        <span className="-mr-2 -mt-1.5 flex shrink-0">
          <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Modifier ${name}`} title="Modifier" onClick={onEdit}><PencilLine aria-hidden="true" /></Button>
          {onDelete && (
            <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:bg-error-soft hover:text-error-ink" aria-label={`Supprimer ${name}`} title="Supprimer" onClick={onDelete}><Trash2 aria-hidden="true" /></Button>
          )}
        </span>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <StatusBadge status={state} size="sm" />
          <span>Seuil d'alerte : {minimum}</span>
        </div>
        {product.ordered !== undefined && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-info-ink">
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            {product.ordered > 0 ? `Suit les commandes : ${product.ordered} en moins aujourd'hui` : 'Suit les commandes'}
          </p>
        )}
        <Meter share={left / full} mark={minimum / full} tone={TONES[state]} className="h-2" />
      </div>

      <div className="flex items-center gap-2">
        <Counter label={name} value={Math.max(0, left)} max={9999} onChange={(next) => onMove(next - left)} className="flex-1" />
        {!!product.sellPrice && (
          <Button variant="tertiary" className="h-[3.25rem] flex-1 rounded-2xl" disabled={left <= 0} onClick={onSell}><ShoppingCart aria-hidden="true" />Vendre</Button>
        )}
      </div>
    </motion.li>
  );
});
