'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@zntr/utils'

/** A collapsible sidebar group. The choice is remembered per browser. */
export function SidebarSection({
  id,
  title,
  actions,
  className,
  children,
}: {
  id: string
  title: string
  actions?: ReactNode
  className?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(true)
  const storageKey = `sidebar-section:${id}`

  useEffect(() => {
    setOpen(window.localStorage.getItem(storageKey) !== 'closed')
  }, [storageKey])

  const toggle = () => {
    window.localStorage.setItem(storageKey, open ? 'closed' : 'open')
    setOpen(!open)
  }

  return (
    <section className={className}>
      <div className="flex h-7 items-center justify-between gap-1 px-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={toggle}
          className="group/heading flex min-w-0 flex-1 items-center gap-1 rounded-sm text-left text-xs font-medium text-muted-foreground transition-colors select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <span className="truncate">{title}</span>
          <ChevronRight
            aria-hidden="true"
            className={cn(
              'size-3 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
              open && 'rotate-90',
            )}
          />
        </button>
        {actions}
      </div>
      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
          open
            ? 'visible grid-rows-[1fr] opacity-100'
            : 'invisible grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </section>
  )
}
