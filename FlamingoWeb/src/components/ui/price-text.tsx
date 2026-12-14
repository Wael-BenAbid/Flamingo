import { cn } from "@/lib/utils"

export interface PriceTextProps {
  amount: number | string
  currency?: string
  size?: "large" | "medium" | "small"
  sign?: boolean
  className?: string
  color?: "default" | "primary" | "muted" | "success" | "warning" | "error"
}

export function PriceText({
  amount,
  currency = "DT",
  size = "medium",
  sign = false,
  className,
  color = "default",
}: PriceTextProps) {
  const formattedAmount = typeof amount === "number" ? amount.toFixed(2) : amount
  const displayAmount = sign && !formattedAmount.startsWith("-") ? `+${formattedAmount}` : formattedAmount

  const sizeClasses = {
    large: "text-price-lg",
    medium: "text-price-md",
    small: "text-price-sm",
  }

  const colorClasses = {
    default: "text-foreground",
    primary: "text-primary",
    muted: "text-muted-foreground",
    success: "text-success",
    warning: "text-warning",
    error: "text-error",
  }

  return (
    <span
      className={cn(
        "tabular-nums font-mono font-semibold",
        sizeClasses[size],
        colorClasses[color],
        "whitespace-nowrap",
        className
      )}
    >
      {displayAmount}
      <span className="ml-1 font-normal text-body-sm text-muted-foreground">{currency}</span>
    </span>
  )
}

export interface TimerTextProps {
  seconds: number
  size?: "large" | "medium"
  showHours?: boolean
  className?: string
  urgentThreshold?: number
  warningThreshold?: number
}

export function TimerText({
  seconds,
  size = "large",
  showHours = false,
  className,
  urgentThreshold = 900, // 15 min
  warningThreshold = 600, // 10 min
}: TimerTextProps) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60

  const display = showHours && hours > 0
    ? `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
    : `${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`

  let colorClass = "text-foreground"
  if (seconds > urgentThreshold) {
    colorClass = "text-error"
  } else if (seconds > warningThreshold) {
    colorClass = "text-warning"
  }

  const sizeClasses = {
    large: "text-timer-lg",
    medium: "text-timer-md",
  }

  return (
    <span
      className={cn(
        "tabular-nums font-mono font-semibold",
        sizeClasses[size],
        colorClass,
        "whitespace-nowrap",
        className
      )}
    >
      {display}
    </span>
  )
}