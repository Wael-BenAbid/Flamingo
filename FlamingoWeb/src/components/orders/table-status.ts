export type OrderTableStatus = 'free' | 'occupied' | 'to-pay' | 'reserved' | 'cleaning';

/** Fixed colours: a booked table looks the same whatever the accent chosen in Paramètres. */
export const TABLE_STATUS: Record<OrderTableStatus, { label: string; tile: string; text: string; chair: string }> = {
  free: { label: 'Libre', tile: 'border-success/30 bg-success-soft hover:border-success', text: 'text-success-ink', chair: 'bg-success/40' },
  occupied: { label: 'Occupée', tile: 'border-info/25 bg-info-soft hover:border-info', text: 'text-info-ink', chair: 'bg-info/35' },
  reserved: { label: 'Réservée', tile: 'border-rose-200 bg-rose-50 hover:border-rose-400', text: 'text-rose-700', chair: 'bg-rose-300' },
  'to-pay': { label: 'À payer', tile: 'border-warning/40 bg-warning-soft hover:border-warning', text: 'text-warning-ink', chair: 'bg-warning/50' },
  cleaning: { label: 'Nettoyage', tile: 'border-border bg-muted hover:border-foreground/30', text: 'text-muted-foreground', chair: 'bg-muted-foreground/30' },
};
