import { useEffect, useState, type ReactNode } from "react"

import { skyAt } from "@/lib/sun"
import { cn } from "@/lib/utils"

/* Four identical waves in a row: sliding by half the drawing loops without a jump. */
const WAVE = "M0 60C150 20 450 100 600 60S1050 100 1200 60S1650 100 1800 60S2250 100 2400 60V240H0Z"
// Whole names: Tailwind drops the classes that it cannot read in the code.
const SKY = { dawn: "sky-dawn", day: "sky-day", dusk: "sky-dusk", night: "sky-night" }
const LAYERS = [
  { name: "back", height: "44%", seconds: 34, reverse: false },
  { name: "mid", height: "34%", seconds: 23, reverse: true },
  { name: "front", height: "22%", seconds: 16, reverse: false },
]
const GLINTS = [
  { bottom: "31%", width: 64 },
  { bottom: "25%", width: 96 },
  { bottom: "18%", width: 74 },
  { bottom: "11%", width: 112 },
]

/** The sea in front of the club, under the sky of the hour. White text goes on the left. */
export function Seascape({ children, className }: { children?: ReactNode; className?: string }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5 * 60_000)
    return () => clearInterval(timer)
  }, [])

  const { sky, progress } = skyAt(now)
  const left = `${54 + progress * 34}%`
  const bottom = `${30 + Math.sin(Math.PI * progress) * 42}%`

  return (
    <div className={cn("relative isolate overflow-hidden text-white", SKY[sky], className)}>
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        {sky === "night" && <div className="stars absolute inset-x-0 top-0 h-3/5 animate-twinkle" />}
        <span className={cn("absolute h-14 w-14 -translate-x-1/2 rounded-full sm:h-16 sm:w-16", sky === "night" ? "moon" : "sun")} style={{ left, bottom }} />
        {LAYERS.map(({ name, height, seconds, reverse }) => (
          <svg
            key={name}
            viewBox="0 46 2400 194"
            preserveAspectRatio="none"
            className="wave"
            style={{ height, animationDuration: `${seconds}s`, animationDirection: reverse ? "reverse" : "normal" }}
          >
            <path d={WAVE} style={{ fill: `rgb(var(--wave-${name}))` }} />
          </svg>
        ))}
        {GLINTS.map((glint, i) => (
          <span
            key={glint.bottom}
            className="glint absolute h-[3px] rounded-full animate-glint"
            style={{ left, bottom: glint.bottom, width: glint.width, marginLeft: -glint.width / 2, animationDelay: `${i * -1.1}s` }}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-r from-overlay/60 via-overlay/30 to-transparent lg:via-overlay/10" />
      </div>
      {children}
    </div>
  )
}
