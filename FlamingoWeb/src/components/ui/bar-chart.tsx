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
 * recessive gridlines, a tooltip on hover/focus and a screen-reader table.
 */
export function BarChart({
  data,
  valueLabel,
  formatValue = (v) => v.toLocaleString("fr-FR"),
  height = 180,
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
                className={cn("absolute inset-x-0 border-t", t === 0 ? "border-border" : "border-dashed border-border/60")}
                style={{ top: `${100 - (t / top) * 100}%` }}
              />
            ))}
          </div>

          {/* bars */}
          <div className="relative flex items-end gap-[2px]" style={{ height }} aria-hidden>
            {data.map((d) => {
              const h = (d.value / top) * 100
              const isActive = active === d.key
              return (
                <div
                  key={d.key}
                  className="group relative flex h-full flex-1 cursor-default items-end justify-center"
                  onMouseEnter={() => setActive(d.key)}
                  onMouseLeave={() => setActive(null)}
                >
                  {d.highlight && d.value > 0 && (
                    <span className="absolute text-xs font-semibold text-foreground tabular-nums" style={{ bottom: `calc(${h}% + 4px)` }}>
                      {formatValue(d.value)}
                    </span>
                  )}
                  <div
                    className={cn(
                      "w-full max-w-[28px] rounded-t-[4px] transition-colors duration-150",
                      d.highlight ? "bg-navy" : isActive ? "bg-[#5F7697]" : "bg-[#8EA1BB]"
                    )}
                    style={{ height: d.value > 0 ? `max(${h}%, 2px)` : 0 }}
                  />
                  {isActive && (
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-level-3">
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
          <div className="mt-2 flex gap-[2px]" aria-hidden>
            {data.map((d, i) => (
              <span
                key={d.key}
                className={cn(
                  "flex-1 truncate text-center text-[11px] text-muted-foreground",
                  d.highlight && "font-semibold text-foreground",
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
