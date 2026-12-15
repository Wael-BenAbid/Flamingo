import type { ComponentType, ReactNode } from "react"
import type { LucideProps } from "lucide-react"

import { cn } from "@/lib/utils"

type Icon = ComponentType<LucideProps>

/* ------------------------------------------------------------------ */
/* Page header: one h1 per page, description, actions on the right.   */
/* ------------------------------------------------------------------ */

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-[28px] sm:leading-9">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">{actions}</div>}
    </header>
  )
}

/* ------------------------------------------------------------------ */
/* Section panel                                                       */
/* ------------------------------------------------------------------ */

export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn("rounded-xl border border-border bg-card", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 px-5 py-4">
          <div className="min-w-0">
            {title && <h3 className="text-base font-semibold tracking-tight text-foreground">{title}</h3>}
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* KPI card                                                            */
/* ------------------------------------------------------------------ */

export type KpiTone = "neutral" | "success" | "warning" | "danger" | "brand"

const toneIcon: Record<KpiTone, string> = {
  neutral: "bg-navy-soft text-navy",
  success: "bg-success-soft text-success-ink",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-error-soft text-error-ink",
  brand: "bg-coral-soft text-coral-ink",
}

export function KpiCard({
  label,
  value,
  unit,
  hint,
  icon: IconCmp,
  tone = "neutral",
  loading,
  className,
}: {
  label: string
  value: ReactNode
  unit?: string
  hint?: ReactNode
  icon?: Icon
  tone?: KpiTone
  loading?: boolean
  className?: string
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5", className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 text-sm font-medium leading-snug text-muted-foreground">{label}</p>
        {IconCmp && (
          <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg sm:h-9 sm:w-9", toneIcon[tone])} aria-hidden>
            <IconCmp className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      {loading ? (
        <div className="h-8 w-24 animate-pulse rounded-md bg-muted" />
      ) : (
        <p className="flex items-baseline gap-1.5 text-[26px] font-bold leading-8 tracking-tight text-foreground tabular-nums">
          <span className="truncate">{value}</span>
          {unit && <span className="text-sm font-semibold text-muted-foreground">{unit}</span>}
        </p>
      )}
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Empty state                                                         */
/* ------------------------------------------------------------------ */

export function EmptyState({
  icon: IconCmp,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon?: Icon
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2 px-4 py-8" : "gap-3 px-6 py-14",
        className
      )}
    >
      {IconCmp && (
        <span className="grid h-12 w-12 place-items-center rounded-full bg-secondary text-muted-foreground" aria-hidden>
          <IconCmp className="h-6 w-6" />
        </span>
      )}
      <p className="text-base font-semibold text-foreground">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Segmented control (filters with 2–5 options)                        */
/* ------------------------------------------------------------------ */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: ReactNode; count?: number }[]
  label: string
  className?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex max-w-full gap-1 overflow-x-auto rounded-lg bg-secondary p-1", className)}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "bg-card text-foreground shadow-level-1" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {opt.label}
            {opt.count !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs tabular-nums",
                  active ? "bg-navy-soft text-navy" : "bg-card/70 text-muted-foreground"
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
