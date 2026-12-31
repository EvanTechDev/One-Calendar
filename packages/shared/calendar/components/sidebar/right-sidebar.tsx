import { Bookmark } from 'lucide-react'

import { ClockDashed } from '#calendar/components/icons/clock-dashed'
import { Button } from '@zntr/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@zntr/ui/tooltip'
import BookmarkPanel from './bookmark-panel'
import { CountdownTool } from './countdown'
import { useState } from 'react'
import { cn } from '@zntr/utils'

import { translations, useLanguage } from '@zntr/i18n/calendar'
import type { CalendarEvent, ViewType } from '#calendar/lib/calendar-types'

interface RightSidebarProps {
  onViewChange?: (view: ViewType) => void
  onEventClick: (event: CalendarEvent) => void
}

export default function RightSidebar({
  onViewChange: _onViewChange,
  onEventClick,
}: RightSidebarProps) {
  const [language] = useLanguage()
  const t = translations[language]
  const [bookmarkPanelOpen, setBookmarkPanelOpen] = useState(false)
  const [countdownOpen, setCountdownOpen] = useState(false)

  return (
    <TooltipProvider delayDuration={300}>
      {/* max-md:hidden: on the Mobile Form the bookmark and countdown panels
          live in the left drawer's bottom tabs (ADR-0019); this rail has no
          mobile surface. The main area drops its pr-14 in step. */}
      <div className="absolute top-14 right-0 bottom-0 z-30 flex w-14 flex-col items-center border-l border-border bg-surface py-3 max-md:hidden">
        <div className="flex flex-1 flex-col items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-9 rounded-md"
                onClick={() => setBookmarkPanelOpen(true)}
                aria-label={t.bookmarks}
              >
                <Bookmark className="size-5 text-muted-foreground" />
              </Button>
            </TooltipTrigger>
            <TooltipContent className="select-none">
              {t.bookmarks}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  'size-9 rounded-md',
                  countdownOpen && 'bg-accent text-foreground',
                )}
                onClick={() => setCountdownOpen(true)}
                aria-label={t.countdownTitle}
              >
                <ClockDashed className="size-5 text-muted-foreground" />
              </Button>
            </TooltipTrigger>
            <TooltipContent className="select-none">
              {t.countdownTitle}
            </TooltipContent>
          </Tooltip>

          <CountdownTool open={countdownOpen} onOpenChange={setCountdownOpen} />
        </div>
      </div>

      <BookmarkPanel
        open={bookmarkPanelOpen}
        onOpenChange={setBookmarkPanelOpen}
        onEventClick={onEventClick}
      />
    </TooltipProvider>
  )
}
