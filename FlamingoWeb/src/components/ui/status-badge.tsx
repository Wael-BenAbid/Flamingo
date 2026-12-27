import { cn } from "@/lib/utils"

export type TableStatus = "free" | "occupied" | "to-pay" | "reserved" | "cleaning"
export type KitchenStatus = "pending" | "preparing" | "ready" | "served" | "cancelled"
export type InventoryStatus = "ok" | "low" | "critical"

export type StatusType = TableStatus | KitchenStatus | InventoryStatus

interface StatusConfig {
  label: string
  /** Soft background + ink text, from the theme's status palette. */
  badge: string
  /** Solid dot colour. */
  dot: string
}

const tableStatusConfig: Record<TableStatus, StatusConfig> = {
  free: { label: "Libre", badge: "bg-success-soft text-success-ink", dot: "bg-success" },
  occupied: { label: "Occupée", badge: "bg-info-soft text-info-ink", dot: "bg-info" },
  "to-pay": { label: "À payer", badge: "bg-warning-soft text-warning-ink", dot: "bg-warning" },
  reserved: { label: "Réservée", badge: "bg-rose-100 text-rose-700", dot: "bg-rose-400" },
  cleaning: { label: "Nettoyage", badge: "bg-muted text-muted-foreground", dot: "bg-muted-foreground/60" },
}

const kitchenStatusConfig: Record<KitchenStatus, StatusConfig> = {
  pending: { label: "En attente", badge: "bg-warning-soft text-warning-ink", dot: "bg-warning" },
  preparing: { label: "En préparation", badge: "bg-info-soft text-info-ink", dot: "bg-info" },
  ready: { label: "Prête", badge: "bg-success-soft text-success-ink", dot: "bg-success" },
  served: { label: "Servie", badge: "bg-muted text-muted-foreground", dot: "bg-muted-foreground/60" },
  cancelled: { label: "Annulée", badge: "bg-error-soft text-error-ink", dot: "bg-error" },
}

const inventoryStatusConfig: Record<InventoryStatus, StatusConfig> = {
  ok: { label: "En stock", badge: "bg-success-soft text-success-ink", dot: "bg-success" },
  low: { label: "Stock bas", badge: "bg-warning-soft text-warning-ink", dot: "bg-warning" },
  critical: { label: "Épuisé", badge: "bg-error-soft text-error-ink", dot: "bg-error" },
}

interface StatusBadgeProps {
  status: StatusType
  size?: "sm" | "md" | "lg"
  /** Shows a coloured dot before the label. */
  showIcon?: boolean
  dotOnly?: boolean
  className?: string
}

export function StatusBadge({
  status,
  size = "md",
  showIcon = true,
  dotOnly = false,
  className,
}: StatusBadgeProps) {
  const config: StatusConfig =
    (tableStatusConfig as Record<string, StatusConfig>)[status] ??
    (kitchenStatusConfig as Record<string, StatusConfig>)[status] ??
    (inventoryStatusConfig as Record<string, StatusConfig>)[status]

  const sizeClasses = {
    sm: "h-6 px-2 text-xs gap-1.5",
    md: "h-7 px-2.5 text-sm gap-1.5",
    lg: "h-8 px-3 text-sm gap-2",
  }

  if (dotOnly) {
    return (
      <span className={cn("inline-flex items-center", className)} title={config.label}>
        <span className={cn("h-2.5 w-2.5 rounded-full", config.dot)} aria-hidden="true" />
        <span className="sr-only">{config.label}</span>
      </span>
    )
  }

  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full font-semibold",
        sizeClasses[size],
        config.badge,
        className
      )}
    >
      {showIcon && <span className={cn("h-1.5 w-1.5 rounded-full", config.dot)} aria-hidden="true" />}
      {config.label}
    </span>
  )
}
