import { forwardRef } from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center border border-transparent bg-clip-padding font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-navy-light active:bg-primary",
        secondary: "bg-secondary text-secondary-foreground hover:bg-ivory-dark active:bg-secondary",
        success: "bg-success-ink text-white hover:bg-success-ink/90 active:bg-success-ink",
        tertiary: "bg-coral-soft text-coral-ink hover:bg-coral-soft/80 active:bg-coral-soft",
        outline: "border-border bg-card text-foreground hover:border-foreground/20 hover:bg-secondary/70 hover:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        ghost: "hover:bg-muted hover:text-foreground dark:hover:bg-muted/50",
        destructive: "bg-error-ink text-white hover:bg-error-ink/90 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        xs: "h-6 gap-1 rounded-md px-2 text-xs [&_svg:not([class*='size-'])]:size-3 touch-target-min",
        sm: "h-8 gap-1 rounded-md px-2.5 text-sm [&_svg:not([class*='size-'])]:size-3.5 touch-target-min",
        default: "h-10 gap-1.5 rounded-lg px-4 text-sm [&_svg:not([class*='size-'])]:size-4 touch-target-min",
        lg: "h-12 gap-2 rounded-lg px-6 text-base [&_svg:not([class*='size-'])]:size-5 touch-target-comfortable",
        xl: "h-14 gap-2 rounded-xl px-8 text-lg [&_svg:not([class*='size-'])]:size-6 touch-target-comfortable",
        icon: "size-10 rounded-lg [&_svg:not([class*='size-'])]:size-4 touch-target-min",
        "icon-sm": "size-8 rounded-md [&_svg:not([class*='size-'])]:size-3.5 touch-target-min",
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
