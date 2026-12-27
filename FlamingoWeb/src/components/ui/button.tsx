import { forwardRef } from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center border border-transparent bg-clip-padding font-semibold whitespace-nowrap transition duration-200 ease-standard outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/45 active:scale-[0.96] active:duration-75 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary: "bg-primary-gradient text-white shadow-glow hover:brightness-110",
        secondary: "bg-secondary text-secondary-foreground hover:bg-neutral-200",
        success: "bg-success-ink text-white hover:brightness-110 dark:text-neutral-50",
        tertiary: "bg-primary-soft text-primary-ink hover:bg-primary/20",
        outline: "border-border bg-card text-foreground shadow-level-1 hover:border-foreground/20 hover:bg-muted",
        ghost: "hover:bg-muted hover:text-foreground",
        destructive: "bg-destructive text-white hover:brightness-110 focus-visible:ring-destructive/40",
        link: "text-primary-ink underline-offset-4 hover:underline",
      },
      size: {
        xs: "h-6 gap-1 rounded-lg px-2 text-xs [&_svg:not([class*='size-'])]:size-3 touch-target-min",
        sm: "h-8 gap-1 rounded-lg px-3 text-sm [&_svg:not([class*='size-'])]:size-3.5 touch-target-min",
        default: "h-10 gap-2 rounded-xl px-5 text-sm [&_svg:not([class*='size-'])]:size-4 touch-target-min",
        lg: "h-12 gap-2 rounded-xl px-6 text-base [&_svg:not([class*='size-'])]:size-5 touch-target-comfortable",
        xl: "h-14 gap-2 rounded-2xl px-8 text-lg [&_svg:not([class*='size-'])]:size-6 touch-target-comfortable",
        icon: "size-10 rounded-xl [&_svg:not([class*='size-'])]:size-4 touch-target-min",
        "icon-sm": "size-8 rounded-lg [&_svg:not([class*='size-'])]:size-3.5 touch-target-min",
        "icon-lg": "size-12 rounded-xl [&_svg:not([class*='size-'])]:size-5 touch-target-comfortable",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  }
)

const Button = forwardRef<
  HTMLButtonElement,
  ButtonPrimitive.Props & VariantProps<typeof buttonVariants>
>(({ className, variant = "primary", size = "default", ...props }, ref) => {
  return (
    <ButtonPrimitive
      ref={ref}
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
})

Button.displayName = "Button"

export { Button, buttonVariants }
