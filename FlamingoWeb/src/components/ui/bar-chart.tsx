import { useState } from "react"

import { cn } from "@/lib/utils"

export interface BarDatum {
  key: string
  /** Short axis label (e.g. "lun. 14"). */
  label: string
  /** Full label for the tooltip and the data table. */
  fullLabel: string
  value: number
  /** Highlighted bar (e.g. today). */
  highlight?: boolean
}

/**
 * Single-series column chart in plain HTML: one hue, today emphasised,
 * recessive gridlines, a tooltip on hover or tap and a screen-reader table.
 */
export function BarChart({
  data,
  valueLabel,
  formatValue = (v) => v.toLocaleString("fr-FR"),
  height = 200,
  className,
}: {
  data: BarDatum[]
  valueLabel: string
  formatValue?: (v: number) => string
  height?: number
  className?: string
}) {
  const [active, setActive] = useState<string | null>(null)
  const max = Math.max(1, ...data.map((d) => d.value))
  const step = niceStep(max)
  const top = Math.ceil(max / step) * step
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)

  return (
    <div className={cn("w-full", className)}>
      <div className="flex gap-3">
        {/* y axis */}
        <div className="relative w-6 shrink-0 text-right text-[11px] text-muted-foreground tabular-nums" style={{ height }} aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - (t / top) * 100}%` }}>
              {t}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          {/* grid */}
          <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height }} aria-hidden>
            {ticks.map((t) => (
              <div
                key={t}
                className={cn("absolute inset-x-0 border-t", t === 0 ? "border-border" : "border-dashed border-border/70")}
                style={{ top: `${100 - (t / top) * 100}%` }}
              />
            ))}
          </div>

          {/* bars */}
          <div className="relative flex items-end gap-1 sm:gap-2" style={{ height }} aria-hidden>
            {data.map((d, i) => {
              const h = (d.value / top) * 100
              const isActive = active === d.key
              const delay = `${i * 35}ms`
              return (
                <div
                  key={d.key}
                  className="relative flex h-full flex-1 cursor-default items-end justify-center"
                  onPointerEnter={() => setActive(d.key)}
                  onPointerLeave={() => setActive(null)}
                >
                  {d.highlight && d.value > 0 && !isActive && (
                    <span className="absolute animate-rise font-heading text-sm font-bold text-primary-ink" style={{ bottom: `calc(${h}% + 4px)`, animationDelay: delay }}>
                      {formatValue(d.value)}
                    </span>
                  )}
                  <div
                    className={cn(
                      "w-full max-w-[34px] origin-bottom animate-grow-up rounded-t-lg transition-colors duration-200",
                      d.highlight ? "bg-primary-gradient shadow-glow" : isActive ? "bg-primary/60" : "bg-bar"
                    )}
                    style={{ height: d.value > 0 ? `max(${h}%, 3px)` : 0, animationDelay: delay }}
                  />
                  {isActive && (
                    <div
                      className={cn(
                        "pointer-events-none absolute z-10 mb-2 whitespace-nowrap rounded-xl border border-border bg-popover px-3 py-2 text-xs shadow-level-4",
                        // Near an edge the tooltip opens towards the middle.
                        i < 2 ? "left-0" : i > data.length - 3 ? "right-0" : "left-1/2 -translate-x-1/2"
                      )}
                      style={{ bottom: `${Math.min(h, 68)}%` }}
                    >
                      <p className="font-semibold text-foreground">{d.fullLabel}</p>
                      <p className="mt-0.5 text-muted-foreground">
                        {valueLabel} : <span className="font-semibold text-foreground tabular-nums">{formatValue(d.value)}</span>
                      </p>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* x axis */}
          <div className="mt-2 flex gap-1 sm:gap-2" aria-hidden>
            {data.map((d, i) => (
              <span
                key={d.key}
                className={cn(
                  "flex-1 truncate text-center text-[11px] text-muted-foreground",
                  d.highlight && "font-bold text-primary-ink",
                  // Thin the labels on narrow screens: every other day.
                  !d.highlight && i % 2 === 1 && "max-sm:invisible"
                )}
              >
                {d.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <table className="sr-only">
        <thead>
          <tr>
            <th scope="col">Jour</th>
            <th scope="col">{valueLabel}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.fullLabel}</th>
              <td>{formatValue(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function niceStep(max: number) {
  const raw = max / 4
  const pow = 10 ** Math.floor(Math.log10(raw))
  const n = raw / pow
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10
  return Math.max(1, nice * pow)
}
