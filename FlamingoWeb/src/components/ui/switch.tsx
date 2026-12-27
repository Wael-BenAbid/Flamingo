import { Switch as SwitchPrimitive } from "@base-ui/react/switch"

import { cn } from "@/lib/utils"

/** The thumb stretches while pressed, then springs to the other side. */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "group/switch relative inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-neutral-300 px-[3px] outline-none transition-shadow duration-300 after:absolute after:-inset-2.5 focus-visible:ring-3 focus-visible:ring-ring/45 data-checked:bg-primary-gradient data-checked:shadow-glow data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block h-[22px] w-[22px] rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.28)] transition-[transform,width] duration-300 ease-spring group-active/switch:w-[26px] data-checked:translate-x-5 group-active/switch:data-checked:translate-x-4"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
