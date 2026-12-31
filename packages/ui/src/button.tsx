import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'

import { cn } from '@zntr/utils'

/**
 * Button recipes follow the Campsite vocabulary: a raised "base" surface,
 * a dark "primary" action, a translucent "flat" fill and a bare "plain"
 * hover. Hover is a soft top-lit gradient rather than a colour swap, so
 * every variant (and every custom background passed in) responds the same.
 */
const buttonVariants = cva(
  [
    'relative isolate inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-md border border-transparent bg-clip-padding align-middle font-medium outline-none transition-[box-shadow,color,opacity] duration-100',
    'focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-0',
    'disabled:pointer-events-none disabled:opacity-50',
    'aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4',
  ].join(' '),
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-button-primary hover:brightness-110 active:brightness-95',
        outline:
          'border-border bg-surface text-foreground shadow-button-base hover:bg-surface-secondary dark:bg-surface-quaternary dark:hover:bg-surface-hover',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-[#e8e8e8] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground dark:hover:bg-[#303030]',
        flat: 'bg-black/[0.05] text-foreground hover:bg-black/[0.08] dark:bg-white/[0.07] dark:hover:bg-white/[0.11]',
        ghost:
          'text-foreground hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground',
        destructive:
          'bg-destructive text-destructive-foreground shadow-button-primary hover:brightness-105 focus-visible:ring-destructive/25',
        link: 'text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground',
      },
      size: {
        default:
          'h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        xs: "h-6 gap-1 rounded px-2 text-xs in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1.5 rounded-md px-2 text-[13px] in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-10 gap-2 rounded-lg px-4 text-[15px] has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3',
        icon: 'size-8',
        'icon-xs':
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-md [&_svg:not([class*='size-'])]:size-3",
        'icon-sm':
          'size-7 rounded-md in-data-[slot=button-group]:rounded-md [&_svg:not([class*="size-"])]:size-3.5',
        'icon-lg': 'size-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
