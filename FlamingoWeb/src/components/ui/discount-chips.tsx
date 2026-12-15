import { cn } from "@/lib/utils"

export interface DiscountChipsProps {
  value: number
  onChange: (value: number) => void
  options?: number[]
  size?: "sm" | "md" | "lg"
  className?: string
}

const DEFAULT_DISCOUNT_OPTIONS = [0, 5, 10, 15, 20]

export function DiscountChips({
  value,
  onChange,
  options = DEFAULT_DISCOUNT_OPTIONS,
  size = "md",
  className,
}: DiscountChipsProps) {
  const sizeClasses = {
    sm: "px-2 py-1 text-xs gap-1",
    md: "px-3 py-1.5 text-sm gap-1.5",
    lg: "px-4 py-2 text-base gap-2",
  }

  const chipSizeClasses = {
    sm: "h-7 min-w-[44px]",
    md: "h-9 min-w-[48px]",
    lg: "h-10 min-w-[56px]",
  }

  return (
    <div
      className={cn(
        "inline-flex flex-wrap items-center justify-center gap-2",
        className
      )}
      role="radiogroup"
      aria-label="Pourcentage de remise"
    >
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
          className={cn(
            "inline-flex items-center justify-center font-medium rounded-full border-2 transition-all duration-fast",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            "active:scale-[0.97]",
            "disabled:opacity-50 disabled:pointer-events-none",
            chipSizeClasses[size],
            value === option
              ? "bg-tertiary text-on-tertiary border-tertiary shadow-level-1"
              : "bg-tertiary-container text-on-tertiary-container border-tertiary-container hover:bg-tertiary-container/80",
            sizeClasses[size]
          )}
        >
          {option}%
        </button>
      ))}
    </div>
  )
}

export interface DiscountChipProps {
  value: number
  selected: boolean
  onClick: () => void
  size?: "sm" | "md" | "lg"
  disabled?: boolean
  className?: string
}

export function DiscountChip({
  value,
  selected,
  onClick,
  size = "md",
  disabled = false,
  className,
}: DiscountChipProps) {
  const sizeClasses = {
    sm: "px-2 py-1 text-xs",
    md: "px-3 py-1.5 text-sm",
    lg: "px-4 py-2 text-base",
  }

  const chipSizeClasses = {
    sm: "h-7 min-w-[44px]",
    md: "h-9 min-w-[48px]",
    lg: "h-10 min-w-[56px]",
  }

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center font-medium rounded-full border-2 transition-all duration-fast",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        "active:scale-[0.97]",
        "disabled:opacity-50 disabled:pointer-events-none",
        chipSizeClasses[size],
        selected
          ? "bg-tertiary text-on-tertiary border-tertiary shadow-level-1"
          : "bg-tertiary-container text-on-tertiary-container border-tertiary-container hover:bg-tertiary-container/80",
        sizeClasses[size],
        className
      )}
    >
      {value}%
    </button>
  )
}