'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { translations, useLanguage } from '@zntr/i18n/calendar'
import { useCountdowns, useBookmarks } from '../providers/data-provider'
import {
  eventDataToCalendarEvent,
  useCalendar,
} from '../providers/calendar-context'
import { useCalendarConnection } from '../connection-boundary'
import BookmarkPanel from './bookmark-panel'
import { CountdownTool, type CountdownInitial } from './countdown'
import { getCountdownGlyph } from './countdown-glyphs'
import {
  calculateDaysLeft,
  TEXT_COLOR_MAP,
} from '#calendar/lib/countdown-days'
import { getEventAccentColor } from '#calendar/lib/event-colors'
import type { CalendarEvent } from '#calendar/lib/calendar-types'

const LIMIT = 3

const headingClass =
  'rounded-sm text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none'
const rowClass =
  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none'

/**
 * The next countdowns and latest bookmarks, shown in the desktop sidebar. The
 * mobile drawer has a tab for each instead (ADR-0019).
 */
export function SidebarHighlights({
  onEventClick,
}: {
  onEventClick: (event: CalendarEvent) => void
}) {
  const [language] = useLanguage()
  const t = translations[language]
  const { readOnly } = useCalendarConnection()
  const { countdowns } = useCountdowns()
  const { bookmarks } = useBookmarks()
  const { events } = useCalendar()
  const [countdownOpen, setCountdownOpen] = useState(false)
  const [countdownInitial, setCountdownInitial] = useState<CountdownInitial>()
  const [bookmarksOpen, setBookmarksOpen] = useState(false)

  const openCountdown = (initial?: CountdownInitial) => {
    setCountdownInitial(initial)
    setCountdownOpen(true)
  }

  const upcoming = countdowns
    .map((countdown) => ({
      ...countdown,
      days: calculateDaysLeft(
        countdown.targetDate.split('T')[0],
        countdown.repeat,
      ),
    }))
    .filter((countdown) => countdown.days >= 0)
    .sort((a, b) => a.days - b.days)
    .slice(0, LIMIT)

  const byId = new Map(events.map((event) => [event.id, event]))
  const latest = [...bookmarks]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, LIMIT)
    .map((bookmark) => ({
      id: bookmark.id,
      event: {
        ...(byId.get(bookmark.eventId) ??
          eventDataToCalendarEvent(bookmark.event)),
        id: bookmark.eventId,
      },
    }))

  return (
    <>
      <section className="mt-5">
        <div className="flex h-7 items-center justify-between px-2">
          <button
            type="button"
            className={headingClass}
            onClick={() => openCountdown()}
          >
            {t.countdownTitle}
          </button>
          {!readOnly && (
            <button
              type="button"
              className={headingClass}
              aria-label={t.countdownAdd}
              onClick={() => openCountdown('create')}
            >
              <Plus className="size-3.5" />
            </button>
          )}
        </div>
        {upcoming.map((countdown) => {
          const Glyph = getCountdownGlyph(countdown.icon ?? 'Clock')
          return (
            <button
              key={countdown.id}
              type="button"
              className={rowClass}
              onClick={() => openCountdown({ id: countdown.id })}
            >
              <span className="flex size-4 shrink-0 items-center justify-center">
                <Glyph
                  size={14}
                  style={{
                    color:
                      TEXT_COLOR_MAP[countdown.color ?? 'bg-blue-500'] ??
                      '#3b82f6',
                  }}
                />
              </span>
              <span className="min-w-0 flex-1 truncate">{countdown.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {countdown.days === 0 ? (
                  t.today
                ) : (
                  <>
                    <span className="text-sm font-semibold text-foreground">
                      {countdown.days}
                    </span>{' '}
                    {t.countdownDaysLeft}
                  </>
                )}
              </span>
            </button>
          )
        })}
        {upcoming.length === 0 && !readOnly && (
          <button
            type="button"
            className={`${rowClass} text-muted-foreground`}
            onClick={() => openCountdown('create')}
          >
            {t.countdownAdd}
          </button>
        )}
      </section>

      <section className="mt-4">
        <div className="flex h-7 items-center px-2">
          <button
            type="button"
            className={headingClass}
            onClick={() => setBookmarksOpen(true)}
          >
            {t.bookmarks}
          </button>
        </div>
        {latest.map(({ id, event }) => (
          <button
            key={id}
            type="button"
            className={rowClass}
            onClick={() => onEventClick(event)}
          >
            <span className="flex size-4 shrink-0 items-center justify-center">
              <span
                className="h-3 w-[3px] rounded-full"
                style={{ backgroundColor: getEventAccentColor(event.color) }}
              />
            </span>
            <span className="min-w-0 flex-1 truncate">{event.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {new Date(event.startDate).toLocaleDateString(language, {
                month: 'numeric',
                day: 'numeric',
              })}
            </span>
          </button>
        ))}
        {latest.length === 0 && (
          <p className="px-2 py-1 text-xs text-muted-foreground">
            {t.noBookmarks}
          </p>
        )}
      </section>

      <CountdownTool
        open={countdownOpen}
        onOpenChange={setCountdownOpen}
        initial={countdownInitial}
      />
      <BookmarkPanel
        open={bookmarksOpen}
        onOpenChange={setBookmarksOpen}
        onEventClick={onEventClick}
      />
    </>
  )
}
