import { useEffect, useRef } from "react"
import { animate } from "motion/react"

import { useCalm } from "@/lib/appearance"

const plain = (value: number) => Math.round(value).toLocaleString("fr-FR")

/** A figure that climbs to its value, then goes from the old to the new one. */
export function CountUp({ value, format = plain }: { value: number; format?: (value: number) => string }) {
  const node = useRef<HTMLSpanElement>(null)
  const shown = useRef(0)
  const write = useRef(format)
  write.current = format
  const calm = useCalm()

  useEffect(() => {
    const show = (current: number) => {
      shown.current = current
      // No passing decimals on the way to a whole number.
      if (node.current) node.current.textContent = write.current(Number.isInteger(value) ? Math.round(current) : current)
    }
    if (calm || shown.current === value) return show(value)
    const controls = animate(shown.current, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: show })
    return () => controls.stop()
  }, [value, calm])

  // Screen readers get the final value only.
  return (
    <>
      <span ref={node} aria-hidden="true">{format(shown.current)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  )
}
