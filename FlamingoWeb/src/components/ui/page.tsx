import { useId, type ComponentType, type ReactNode } from "react"
import type { LucideProps } from "lucide-react"
import { motion } from "motion/react"
import { Link } from "react-router-dom"

import { cn } from "@/lib/utils"
import { CountUp } from "./count-up"
import { Skeleton } from "./skeleton"

type Icon = ComponentType<LucideProps>

/** Movement of a pill that slides from one choice to the next. */
export const slide = { type: "spring", stiffness: 480, damping: 36 } as const

/* ------------------------------------------------------------------ */
/* Page header: one h1 per page, description, actions on the right.   */
/* ------------------------------------------------------------------ */

export function PageHeader({
  title,
  description,
  icon: IconCmp,
  actions,
  beside,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  icon?: Icon
  actions?: ReactNode
  /** Actions small enough to stay beside the title on a phone. */
  beside?: boolean
  className?: string
}) {
  return (
    <header className={cn("flex gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between", beside ? "items-center justify-between" : "flex-col", className)}>
      {/* When the title would be crushed, the actions go to the next line. */}
      <div className="flex min-w-0 items-center gap-4 sm:min-w-[20rem] sm:flex-1">
        {IconCmp && (
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary-gradient text-white shadow-glow sm:h-14 sm:w-14" aria-hidden>
            <IconCmp className="h-6 w-6 sm:h-7 sm:w-7" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-foreground sm:text-[34px]">{title}</h1>
          {description && <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground sm:text-base">{description}</p>}
        </div>
      </div>
      {actions && <div className={cn("flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end", beside && "shrink-0")}>{actions}</div>}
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
    <section className={cn("panel", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            {title && <h2 className="text-lg font-semibold leading-snug text-foreground">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn("p-5 sm:p-6", bodyClassName)}>{children}</div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* KPI card                                                            */
/* ------------------------------------------------------------------ */

export type KpiTone = "neutral" | "success" | "warning" | "danger" | "brand"

const toneIcon: Record<KpiTone, string> = {
  neutral: "bg-info-soft text-info-ink",
  success: "bg-success-soft text-success-ink",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-error-soft text-error-ink",
  brand: "bg-primary-soft text-primary-ink",
}

export function KpiCard({
  label,
  value,
  format,
  unit,
  hint,
  icon: IconCmp,
  tone = "neutral",
  loading,
  to,
  className,
}: {
  label: string
  /** A number climbs to its value; anything else is shown as it is. */
  value: ReactNode
  format?: (value: number) => string
  unit?: string
  hint?: ReactNode
  icon?: Icon
  tone?: KpiTone
  loading?: boolean
  /** Page that explains the figure: the card becomes a link. */
  to?: string
  className?: string
}) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 text-sm font-medium leading-snug text-muted-foreground">{label}</p>
        {IconCmp && (
          <span
            className={cn(
              "grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-transform duration-300 ease-spring group-hover:-rotate-6 group-hover:scale-110 sm:h-10 sm:w-10",
              toneIcon[tone]
            )}
            aria-hidden
          >
            <IconCmp className="h-[19px] w-[19px]" />
          </span>
        )}
      </div>
      {loading ? (
        <Skeleton className="h-9 w-24" />
      ) : (
        <p className="flex items-baseline gap-1.5 font-heading text-[32px] font-bold leading-9 text-foreground">
          <span className="truncate">{typeof value === "number" ? <CountUp value={value} format={format} /> : value}</span>
          {unit && <span className="font-sans text-sm font-semibold text-muted-foreground">{unit}</span>}
        </p>
      )}
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </>
  )
  const layout = cn("group flex min-w-0 flex-col gap-3 p-4 sm:p-5", className)
  return to ? <Link to={to} className={cn("panel-link", layout)}>{content}</Link> : <div className={cn("panel", layout)}>{content}</div>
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
        <span className="mb-1 grid h-14 w-14 place-items-center rounded-2xl bg-primary-soft text-primary-ink animate-bob" aria-hidden>
          <IconCmp className="h-7 w-7" />
        </span>
      )}
      <p className="font-heading text-lg font-semibold text-foreground">{title}</p>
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
  onChange: (value: T, from: HTMLElement) => void
  options: { value: T; label: ReactNode; count?: number }[]
  label: string
  className?: string
}) {
  const pill = useId()
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-secondary p-1", className)}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={(event) => onChange(opt.value, event.currentTarget)}
            className={cn(
              "relative inline-flex h-10 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-xl text-sm font-semibold transition-colors sm:px-4",
              opt.count === undefined ? "px-2.5" : "px-1.5 max-sm:h-12 max-sm:text-[13px]",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {active && <motion.span layoutId={pill} transition={slide} className="absolute inset-0 rounded-xl bg-card shadow-level-2" aria-hidden />}
            <span className="relative inline-flex items-center gap-x-1.5 max-sm:flex-col">
              {opt.label}
              {opt.count !== undefined && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums transition-colors",
                    active ? "bg-primary-soft text-primary-ink" : "bg-card/70 text-muted-foreground"
                  )}
                >
                  {opt.count}
                </span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}
