export type OrderTableStatus = 'free' | 'occupied' | 'to-pay' | 'reserved' | 'cleaning';

export const TABLE_STATUS: Record<OrderTableStatus, { label: string; tile: string; text: string; chair: string }> = {
  free: { label: 'Libre', tile: 'border-success/25 bg-success-soft hover:border-success', text: 'text-success-ink', chair: 'bg-success/35' },
  occupied: { label: 'Occupée', tile: 'border-navy/15 bg-navy-soft hover:border-navy/50', text: 'text-navy', chair: 'bg-navy/25' },
  reserved: { label: 'Réservée', tile: 'border-coral/40 bg-coral-soft hover:border-coral', text: 'text-coral-ink', chair: 'bg-coral/50' },
  'to-pay': { label: 'À payer', tile: 'border-warning/30 bg-warning-soft hover:border-warning', text: 'text-warning-ink', chair: 'bg-warning/40' },
  cleaning: { label: 'Nettoyage', tile: 'border-border bg-muted hover:border-foreground/30', text: 'text-muted-foreground', chair: 'bg-muted-foreground/25' },
};
