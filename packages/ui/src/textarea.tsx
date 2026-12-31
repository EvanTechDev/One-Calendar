import * as React from 'react'

import { cn } from '@zntr/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex field-sizing-content min-h-16 w-full rounded-md border border-input bg-card px-2.5 py-2 text-base text-foreground shadow-[inset_0_1px_2px_rgb(27_26_24_/_0.04)] transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground/75 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 md:text-sm dark:bg-card dark:focus-visible:ring-ring/35 dark:aria-invalid:border-destructive/60 dark:aria-invalid:ring-destructive/30',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
