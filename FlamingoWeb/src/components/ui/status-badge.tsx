import { cn } from "@/lib/utils"

export type TableStatus = "free" | "occupied" | "to-pay" | "reserved" | "cleaning"
export type KitchenStatus = "pending" | "preparing" | "ready" | "served" | "cancelled"
export type InventoryStatus = "ok" | "low" | "critical"

export type StatusType = TableStatus | KitchenStatus | InventoryStatus

interface StatusConfig {
  bg: string
  text: string
  darkBg: string
  darkText: string
  icon?: string
}

const tableStatusConfig: Record<TableStatus, StatusConfig> = {
  free: {
    bg: "bg-success-light",
    text: "text-success",
    darkBg: "bg-success-dark",
    darkText: "text-success",
    icon: "✓",
  },
  occupied: {
    bg: "bg-primary-container",
    text: "text-primary",
    darkBg: "bg-[var(--color-primary-container)]",
    darkText: "text-primary",
    icon: "👥",
  },
  "to-pay": {
    bg: "bg-warning-light",
    text: "text-warning",
    darkBg: "bg-warning-dark",
    darkText: "text-warning",
    icon: "💰",
  },
  reserved: {
    bg: "bg-secondary-container",
    text: "text-secondary",
    darkBg: "bg-secondary",
    darkText: "text-secondary-container",
    icon: "📅",
  },
  cleaning: {
    bg: "bg-surface-variant",
    text: "text-on-surface-variant",
    darkBg: "bg-surface-variant",
    darkText: "text-on-surface-variant",
    icon: "🧹",
  },
}

const kitchenStatusConfig: Record<KitchenStatus, StatusConfig> = {
  pending: {
    bg: "bg-warning-light",
    text: "text-warning",
    darkBg: "bg-warning-dark",
    darkText: "text-warning",
    icon: "⏳",
  },
  preparing: {
    bg: "bg-primary-container",
    text: "text-primary",
    darkBg: "bg-[var(--color-primary-container)]",
    darkText: "text-primary",
    icon: "🍳",
  },
  ready: {
    bg: "bg-success-light",
    text: "text-success",
    darkBg: "bg-success-dark",
    darkText: "text-success",
    icon: "✅",
  },
  served: {
    bg: "bg-secondary-container",
    text: "text-secondary",
    darkBg: "bg-secondary",
    darkText: "text-secondary-container",
    icon: "🍽️",
  },
  cancelled: {
    bg: "bg-error-light",
    text: "text-error",
    darkBg: "bg-error-dark",
    darkText: "text-error",
    icon: "❌",
  },
}

const inventoryStatusConfig: Record<InventoryStatus, StatusConfig> = {
  ok: {
    bg: "bg-success-light",
    text: "text-success",
    darkBg: "bg-success-dark",
    darkText: "text-success",
    icon: "✓",
  },
  low: {
    bg: "bg-warning-light",
    text: "text-warning",
    darkBg: "bg-warning-dark",
    darkText: "text-warning",
    icon: "⚠",
  },
  critical: {
    bg: "bg-error-light",
    text: "text-error",
    darkBg: "bg-error-dark",
    darkText: "text-error",
    icon: "🚨",
  },
}

export interface StatusBadgeProps {
  status: StatusType
  size?: "sm" | "md" | "lg"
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
  let config: StatusConfig

  if (["free", "occupied", "to-pay", "reserved", "cleaning"].includes(status)) {
    config = tableStatusConfig[status as TableStatus]
  } else if (["pending", "preparing", "ready", "served", "cancelled"].includes(status)) {
    config = kitchenStatusConfig[status as KitchenStatus]
  } else {
    config = inventoryStatusConfig[status as InventoryStatus]
  }

  const sizeClasses = {
    sm: "px-2 py-0.5 text-xs gap-1",
    md: "px-3 py-1 text-sm gap-1.5",
    lg: "px-4 py-1.5 text-base gap-2",
  }

  const dotSize = {
    sm: "w-1.5 h-1.5",
    md: "w-2 h-2",
    lg: "w-2.5 h-2.5",
  }

  if (dotOnly) {
    return (
      <span
        className={cn(
          "inline-flex items-center",
          sizeClasses[size],
          className
        )}
        style={{
          "--dot-bg": `var(--status-${status}-bg)`,
          "--dot-text": `var(--status-${status}-text)`,
        } as React.CSSProperties}
      >
        <span
          className={cn(
            "rounded-full",
            dotSize[size],
            "bg-[var(--dot-bg)] dark:bg-[var(--dot-bg-dark)]"
          )}
          style={{
            backgroundColor: `var(--status-${status}-bg)`,
          } as React.CSSProperties}
        />
      </span>
    )
  }

  return (
    <span
      className={cn(
        "inline-flex items-center font-medium rounded-full border",
        sizeClasses[size],
        className
      )}
      style={{
        "--status-bg": `var(--status-${status}-bg)`,
        "--status-text": `var(--status-${status}-text)`,
        "--status-bg-dark": `var(--status-${status}-bg-dark)`,
        "--status-text-dark": `var(--status-${status}-text-dark)`,
      } as React.CSSProperties}
    >
      {showIcon && config.icon && (
        <span className="text-base" aria-hidden="true">{config.icon}</span>
      )}
      <span
        className="dark:bg-[var(--status-bg-dark)] dark:text-[var(--status-text-dark)]"
        style={{
          backgroundColor: `var(--status-${status}-bg)`,
          color: `var(--status-${status}-text)`,
        } as React.CSSProperties}
      >
        {status.charAt(0).toUpperCase() + status.slice(1).replace("-", " ")}
      </span>
    </span>
  )
}

// CSS-in-JS style for dynamic status colors
export const statusStyles = {
  table: {
    free: { bg: "var(--color-success-container)", text: "var(--color-success)", darkBg: "var(--color-success-container)", darkText: "var(--color-success)" },
    occupied: { bg: "var(--color-primary-container)", text: "var(--color-primary)", darkBg: "var(--color-primary-container)", darkText: "var(--color-primary)" },
    "to-pay": { bg: "var(--color-warning-container)", text: "var(--color-warning)", darkBg: "var(--color-warning-container)", darkText: "var(--color-warning)" },
    reserved: { bg: "var(--color-secondary-container)", text: "var(--color-secondary)", darkBg: "var(--color-secondary)", darkText: "var(--color-secondary-container)" },
    cleaning: { bg: "var(--color-surface-variant)", text: "var(--color-on-surface-variant)", darkBg: "var(--color-surface-variant)", darkText: "var(--color-on-surface-variant)" },
  },
  kitchen: {
    pending: { bg: "var(--color-warning-container)", text: "var(--color-warning)", darkBg: "var(--color-warning-container)", darkText: "var(--color-warning)" },
    preparing: { bg: "var(--color-primary-container)", text: "var(--color-primary)", darkBg: "var(--color-primary-container)", darkText: "var(--color-primary)" },
    ready: { bg: "var(--color-success-container)", text: "var(--color-success)", darkBg: "var(--color-success-container)", darkText: "var(--color-success)" },
    served: { bg: "var(--color-secondary-container)", text: "var(--color-secondary)", darkBg: "var(--color-secondary)", darkText: "var(--color-secondary-container)" },
    cancelled: { bg: "var(--color-error-container)", text: "var(--color-error)", darkBg: "var(--color-error-container)", darkText: "var(--color-error)" },
  },
  inventory: {
    ok: { bg: "var(--color-success-container)", text: "var(--color-success)", darkBg: "var(--color-success-container)", darkText: "var(--color-success)" },
    low: { bg: "var(--color-warning-container)", text: "var(--color-warning)", darkBg: "var(--color-warning-container)", darkText: "var(--color-warning)" },
    critical: { bg: "var(--color-error-container)", text: "var(--color-error)", darkBg: "var(--color-error-container)", darkText: "var(--color-error)" },
  },
}