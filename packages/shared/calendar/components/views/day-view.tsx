'use client'

import {
  selectionInTimeZone,
  type CalendarSelection,
} from '#calendar/components/views/selection-range'

import { useEffect, useRef, useState } from 'react'
import type React from 'react'
import { format, isSameDay, add } from 'date-fns'
import { cn } from '@zntr/utils'
import type { CalendarEvent } from '#calendar/lib/calendar-types'
import { translations } from '@zntr/i18n/calendar'
import {
  formatSelectionRange,
  clampRangeToDay,
} from '#calendar/components/views/selection-range'
import type { ViewConfig } from '#calendar/lib/calendar-types'
import {
  getEventAccentColor,
  eventFill,
  eventInkStyle,
} from '#calendar/lib/event-colors'
import { isTouchInteraction } from '#calendar/lib/mobile-viewport'
import {
  EventRenderer,
  AllDayEventRenderer,
} from '#calendar/components/views/event-renderer'
import { useEventFilter } from '#calendar/hooks/use-event-filter'
import { useEventResize } from '#calendar/hooks/use-event-resize'
import { fromCalendarDate, toCalendarDate } from '#calendar/lib/zoned-date'

interface DayViewProps {
  date: Date
  events: CalendarEvent[]
  onEventClick: (
    event: CalendarEvent,
    anchorEl?: HTMLElement | null,
    clientX?: number,
    clientY?: number,
  ) => void
  onTimeSlotClick: (startDate: Date, endDate?: Date) => void
  config: ViewConfig
  onEditEvent?: (event: CalendarEvent) => void
  onDeleteEvent?: (event: CalendarEvent) => void
  onBookmarkEvent?: (event: CalendarEvent) => void
  onEventDrop?: (
    event: CalendarEvent,
    newStartDate: Date,
    newEndDate: Date,
  ) => void
  onBackToCalendar?: () => void
  /**
   * Range the event editor is being opened for. Rendered as the same blue box
   * as a live drag — it is the editor popover's anchor (CORE-191) — and
   * disappears when the editor closes and the range is cleared.
   */
  selection?: CalendarSelection | null
}

/** Loop-invariant: the hour rows the day column renders. */
const HOURS = Array.from({ length: 24 }, (_, i) => i)

export default function DayView({
  date,
  events,
  onEventClick,
  onTimeSlotClick,
  config,
  onEditEvent,
  onDeleteEvent,
  onBookmarkEvent,
  onEventDrop,
  onBackToCalendar: _onBackToCalendar,
  selection = null,
}: DayViewProps) {
  const {
    allDayEventsForDate,
    regularEventsForDate,
    layoutEventsForDate,
    layoutEngine,
  } = useEventFilter({ events, config, date })

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const scrolledTimezoneRef = useRef<string | null>(null)
  const [currentTime, setCurrentTime] = useState(new Date())
  const today = toCalendarDate(currentTime, config.timezone)
  const calendarSelection = selectionInTimeZone(selection, config.timezone)
  const t = translations[config.language.code as keyof typeof translations]

  const [draggingEvent, setDraggingEvent] = useState<CalendarEvent | null>(null)
  const [dragStartPosition, setDragStartPosition] = useState<{
    x: number
    y: number
  } | null>(null)
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(
    null,
  )
  const [dragPreview, setDragPreview] = useState<{
    hour: number
    minute: number
  } | null>(null)
  const [dragEventDuration, setDragEventDuration] = useState<number>(0)
  const dragOffsetMinutesRef = useRef(0)
  const longPressTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ignoreNextEventClickRef = useRef(false)
  const isDraggingRef = useRef(false)

  const queueIgnoreEventClick = () => {
    ignoreNextEventClickRef.current = true
    window.setTimeout(() => {
      ignoreNextEventClickRef.current = false
    }, 0)
  }

  const [createSelection, setCreateSelection] = useState<{
    startMinute: number
    endMinute: number
  } | null>(null)
  const createStartMinuteRef = useRef<number | null>(null)
  const isCreatingRef = useRef(false)
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')

  const _menuLabels = {
    edit: t.edit,
    share: t.share,
    bookmark: t.bookmark,
    delete: t.delete,
  }

  useEffect(() => {
    if (
      scrolledTimezoneRef.current !== config.timezone &&
      scrollContainerRef.current
    ) {
      const now = toCalendarDate(new Date(), config.timezone)
      scrollContainerRef.current.scrollTo({
        top: Math.max(0, now.getHours() * 60 + now.getMinutes() - 100),
        behavior: 'auto',
      })
      scrolledTimezoneRef.current = config.timezone
    }
  }, [date, config.timezone])

  useEffect(() => {
    setCurrentTime(new Date())

    const interval = setInterval(() => {
      setCurrentTime(new Date())
    }, 60000)

    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (
        draggingEvent &&
        isDraggingRef.current &&
        dragStartPosition &&
        scrollContainerRef.current
      ) {
        const containerRect = scrollContainerRef.current.getBoundingClientRect()

        const relativeY =
          e.clientY - containerRect.top + scrollContainerRef.current.scrollTop
        const positionMinutes = snapToQuarterHour(relativeY)
        const startMinutes = snapToQuarterHour(
          positionMinutes - dragOffsetMinutesRef.current,
        )

        setDragPreview({
          hour: Math.floor(startMinutes / 60),
          minute: startMinutes % 60,
        })
      }
    }

    const handleMouseUp = () => {
      if (
        draggingEvent &&
        isDraggingRef.current &&
        dragPreview &&
        onEventDrop
      ) {
        const wallStart = new Date(date)
        wallStart.setHours(dragPreview.hour, dragPreview.minute, 0, 0)
        const newStartDate = draggingEvent.isAllDay
          ? wallStart
          : fromCalendarDate(wallStart, config.timezone)

        const newEndDate = add(newStartDate, { minutes: dragEventDuration })

        onEventDrop(draggingEvent, newStartDate, newEndDate)
      }

      // The browser fires `click` AFTER `mouseup`, so clearing the drag flag
      // here would let the event block's onClick open the preview at the drop
      // target. Suppress that one click instead (same mechanism the resize
      // handles and the context menu use).
      if (isDraggingRef.current) queueIgnoreEventClick()
      isDraggingRef.current = false
      setDraggingEvent(null)
      setDragStartPosition(null)
      setDragOffset(null)
      setDragPreview(null)
    }

    if (draggingEvent) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [
    draggingEvent,
    dragStartPosition,
    dragPreview,
    onEventDrop,
    date,
    dragEventDuration,
    config.timezone,
  ])

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      if (!isCreatingRef.current || createStartMinuteRef.current === null)
        return
      const endMinute = getMinutesFromMousePosition(event.clientY)
      setCreateSelection({
        startMinute: createStartMinuteRef.current,
        endMinute,
      })
    }

    const handleMouseUp = () => {
      if (!isCreatingRef.current || createStartMinuteRef.current === null)
        return

      const startMinute = Math.min(
        createStartMinuteRef.current,
        createSelection?.endMinute ?? createStartMinuteRef.current,
      )
      const endMinute = Math.max(
        createStartMinuteRef.current,
        createSelection?.endMinute ?? createStartMinuteRef.current,
      )

      const startDate = new Date(date)
      startDate.setHours(0, startMinute, 0, 0)

      const effectiveEndMinute =
        endMinute === startMinute ? startMinute + 30 : endMinute
      const endDate = new Date(date)
      endDate.setHours(0, Math.min(effectiveEndMinute, 24 * 60), 0, 0)

      onTimeSlotClick(
        fromCalendarDate(startDate, config.timezone),
        fromCalendarDate(endDate, config.timezone),
      )

      isCreatingRef.current = false
      createStartMinuteRef.current = null
      setCreateSelection(null)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [createSelection, date, onTimeSlotClick, config.timezone])

  const handleEventDragStart = (event: CalendarEvent, e: React.MouseEvent) => {
    if (event.viewOnly) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    // Touch (ADR-0019): dragging events with a finger fights scrolling, so
    // it is disabled — but the mousedown must not bubble to the grid, or the
    // tap-to-create path fires underneath and buries the preview the
    // subsequent click opens. Mouse drags keep working at every width.
    if (isTouchInteraction()) {
      e.stopPropagation()
      return
    }
    e.preventDefault()
    e.stopPropagation()

    longPressTimeoutRef.current = setTimeout(() => {
      const start = new Date(event.startDate)
      const end = new Date(event.endDate)

      const durationMs = end.getTime() - start.getTime()
      const durationMinutes = Math.round(durationMs / (1000 * 60))

      let offsetMinutes = 0
      if (!event.isAllDay) {
        const wallStart = toCalendarDate(start, config.timezone)
        const eventStartMinutes =
          wallStart.getHours() * 60 + wallStart.getMinutes()
        offsetMinutes =
          getMinutesFromMousePosition(e.clientY) - eventStartMinutes
      }
      dragOffsetMinutesRef.current = offsetMinutes

      setDraggingEvent(event)
      setDragStartPosition({ x: e.clientX, y: e.clientY })
      setDragEventDuration(durationMinutes)
      isDraggingRef.current = true
    }, 300)
  }

  const handleEventDragEnd = () => {
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current)
      longPressTimeoutRef.current = null
    }
  }

  const snapToQuarterHour = (minutes: number) => {
    const clamped = Math.min(Math.max(minutes, 0), 24 * 60)
    return Math.round(clamped / 15) * 15
  }

  const getMinutesFromMousePosition = (clientY: number) => {
    if (!scrollContainerRef.current) return 0
    const containerRect = scrollContainerRef.current.getBoundingClientRect()
    return snapToQuarterHour(
      clientY - containerRect.top + scrollContainerRef.current.scrollTop,
    )
  }

  const {
    resize,
    beginResize,
    suppressClickRef: suppressResizeClickRef,
  } = useEventResize({
    onEventDrop,
    getMinutesFromMousePosition,
    timeZone: config.timezone,
  })

  const handleGridMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || draggingEvent) return

    const startMinute = getMinutesFromMousePosition(event.clientY)

    // Touch (ADR-0019): a finger on an empty slot must scroll, not start a
    // selection — a tap creates a default-length draft at that time instead.
    // Mouse drag-to-create keeps working at every width.
    if (isTouchInteraction()) {
      const startDate = new Date(date)
      startDate.setHours(0, startMinute, 0, 0)
      const endDate = new Date(date)
      endDate.setHours(0, Math.min(startMinute + 30, 24 * 60), 0, 0)
      onTimeSlotClick(
        fromCalendarDate(startDate, config.timezone),
        fromCalendarDate(endDate, config.timezone),
      )
      return
    }

    createStartMinuteRef.current = startMinute
    isCreatingRef.current = true
    setCreateSelection({ startMinute, endMinute: startMinute })
  }

  const allDayEvents = allDayEventsForDate(date)
  const _regularEvents = regularEventsForDate(date)
  const eventLayouts = layoutEventsForDate(date)

  const eventSpacing = 3
  const allDayEventsHeight =
    allDayEvents.length > 0
      ? allDayEvents.length * 20 + (allDayEvents.length - 1) * eventSpacing
      : 0

  const renderDragPreview = () => {
    if (!dragPreview || !draggingEvent) return null

    const startMinutes = dragPreview.hour * 60 + dragPreview.minute
    const endMinutes = startMinutes + dragEventDuration

    return (
      <div
        className={cn(
          'absolute rounded-md p-2 text-sm overflow-hidden',
          draggingEvent.color,
        )}
        style={{
          top: `${startMinutes}px`,
          height: `${dragEventDuration}px`,
          opacity: 0.6,
          width: `calc(100% - 4px)`,
          left: '2px',
          zIndex: 100,
          border: '2px dashed white',
          backgroundColor: eventFill(getEventAccentColor(draggingEvent.color), isDark),
          pointerEvents: 'none',
        }}
      >
        <div>
          <div
            className="event-mark font-medium leading-tight break-words"
            style={{
              ...eventInkStyle(getEventAccentColor(draggingEvent.color)),
              // Match the real block: wrap to as many lines as the preview's
              // height allows instead of always truncating to one line.
              display: '-webkit-box',
              WebkitBoxOrient: 'vertical',
              WebkitLineClamp: Math.max(
                1,
                Math.floor((dragEventDuration - 8) / 16),
              ),
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {draggingEvent.title}
          </div>
          {dragEventDuration >= 40 && (
            <div className="text-xs text-white/90 truncate">
              {layoutEngine.formatHourMinute(
                dragPreview.hour,
                dragPreview.minute,
              )}{' '}
              -{' '}
              {layoutEngine.formatHourMinute(
                Math.floor(endMinutes / 60),
                endMinutes % 60,
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    // Mobile Form (ADR-0019): a narrower time gutter reclaims width for the
    // single day column. Desktop keeps the 84px constant untouched.
    <div className="calendar-display flex flex-col h-full max-md:[--wv-gutter:3rem]">
      <div className="grid grid-cols-[var(--wv-gutter,84px)_1fr] border-b relative z-30 bg-background">
        <div className="p-2 text-center">
          <div className="text-sm text-muted-foreground">
            {t.weekdays[date.getDay()]}
          </div>
          <div
            className={cn(
              'mx-auto flex h-6 w-6 items-center justify-center text-sm',
              isSameDay(date, today) &&
                'rounded-md bg-cal-today text-cal-today-foreground',
            )}
          >
            {format(date, 'd')}
          </div>
        </div>
        <div className="p-2">
          {}
          <div
            className="relative"
            style={{ height: allDayEventsHeight + 'px' }}
          >
            {allDayEvents.map((event, index) => (
              <AllDayEventRenderer
                key={`allday-${event.id}`}
                event={event}
                index={index}
                config={config}
                isDark={isDark}
                onEventClick={onEventClick}
                onEditEvent={onEditEvent}
                onDeleteEvent={onDeleteEvent}
                onBookmarkEvent={onBookmarkEvent}
                onEventDragStart={handleEventDragStart}
                onEventDragEnd={handleEventDragEnd}
                isDragging={isDraggingRef.current}
                ignoreNextEventClickRef={ignoreNextEventClickRef}
                isDraggingRef={isDraggingRef}
                queueIgnoreEventClick={queueIgnoreEventClick}
                eventSpacing={eventSpacing}
              />
            ))}
          </div>
        </div>
      </div>

      <div
        className="flex-1 grid grid-cols-[var(--wv-gutter,84px)_1fr] overflow-auto select-none"
        ref={scrollContainerRef}
      >
        <div className="relative text-[11px] tabular-nums text-muted-foreground max-md:text-[10px]">
          {HOURS.map((hour) => (
            <div key={hour} className="h-[60px] relative">
              <span
                className={cn(
                  'absolute right-2 max-md:right-1.5',
                  hour === 0 ? 'top-0' : 'top-0 -translate-y-1/2',
                  isSameDay(date, today) &&
                    Math.abs(
                      hour * 60 - (today.getHours() * 60 + today.getMinutes()),
                    ) < 12 &&
                    'invisible',
                )}
              >
                {layoutEngine.formatTimeForDisplay(hour, 0)}
              </span>
            </div>
          ))}
          {isSameDay(date, today) && (
            <span
              className="absolute right-1 -translate-y-1/2 rounded-md bg-cal-now px-1 py-px text-[10px] font-semibold text-background"
              style={{
                top: `${today.getHours() * 60 + today.getMinutes()}px`,
              }}
            >
              {layoutEngine.formatHourMinute(
                today.getHours(),
                today.getMinutes(),
              )}
            </span>
          )}
        </div>

        <div
          className="relative border-l select-none"
          onMouseDown={handleGridMouseDown}
        >
          {HOURS.map((hour) => (
            <div key={hour} className="h-[60px] border-t" />
          ))}

          {eventLayouts.map(
            (
              {
                event,
                start,
                end,
                left,
                leftOffset,
                width,
                widthOffset,
                depth,
                isMultiDay,
              },
              stackIndex,
            ) => (
              <EventRenderer
                key={event.id}
                event={event}
                layout={{
                  start,
                  end,
                  left,
                  leftOffset,
                  width,
                  widthOffset,
                  depth,
                  isMultiDay,
                }}
                stackIndex={stackIndex}
                config={config}
                isDark={isDark}
                onEventClick={onEventClick}
                onEditEvent={onEditEvent}
                onDeleteEvent={onDeleteEvent}
                onBookmarkEvent={onBookmarkEvent}
                onEventDragStart={handleEventDragStart}
                onEventDragEnd={handleEventDragEnd}
                onEventResizeStart={beginResize}
                resizeOverride={
                  resize?.event.id === event.id
                    ? {
                        startMinutes: resize.liveStart,
                        endMinutes: resize.liveEnd,
                      }
                    : null
                }
                suppressResizeClickRef={suppressResizeClickRef}
                isDragging={isDraggingRef.current}
                ignoreNextEventClickRef={ignoreNextEventClickRef}
                isDraggingRef={isDraggingRef}
                queueIgnoreEventClick={queueIgnoreEventClick}
              />
            ),
          )}

          {createSelection && (
            <div
              data-create-selection
              className="absolute left-0 right-0 rounded-md border border-cal-accent/40 bg-cal-accent/10 pointer-events-none"
              style={{
                top: `${Math.min(createSelection.startMinute, createSelection.endMinute)}px`,
                height: `${Math.max(Math.abs(createSelection.endMinute - createSelection.startMinute), 15)}px`,
                zIndex: 5,
              }}
            >
              {/* `cal-accent-ink`, not `cal-accent`: an identity colour is
                  tuned to read as a hue, and yellow on white is 1.53:1. */}
              <div className="px-2 pt-1 text-xs font-medium text-cal-accent-ink">
                {formatSelectionRange(
                  createSelection.startMinute,
                  createSelection.endMinute,
                  (hour, min) => layoutEngine.formatHourMinute(hour, min),
                )}
              </div>
            </div>
          )}

          {/* The editor's anchor: the committed/draft range, kept visible
              while the editor popover is open (CORE-191) and following the
              editor's date-time fields. A range wider than this day renders
              clamped to the day; a range that misses it renders nothing. */}
          {calendarSelection &&
            !createSelection &&
            (() => {
              const slice = clampRangeToDay(calendarSelection, date)
              if (!slice) return null
              const { startMinute, endMinute } = slice
              return (
                <div
                  data-create-selection
                  className="absolute left-0 right-0 rounded-md border border-cal-accent/40 bg-cal-accent/10 pointer-events-none"
                  style={{
                    top: `${startMinute}px`,
                    height: `${Math.max(endMinute - startMinute, 15)}px`,
                    zIndex: 5,
                  }}
                >
                  {/* `cal-accent-ink`, not `cal-accent`: an identity colour is
                      tuned to read as a hue, and yellow on white is 1.53:1. */}
                  <div className="px-2 pt-1 text-xs font-medium text-cal-accent-ink">
                    {formatSelectionRange(startMinute, endMinute, (hour, min) =>
                      layoutEngine.formatHourMinute(hour, min),
                    )}
                  </div>
                </div>
              )
            })()}

          {}
          {dragPreview && renderDragPreview()}

          {(() => {
            const isToday = isSameDay(date, today)

            if (!isToday) return null

            const currentHours = today.getHours()
            const currentMinutes = today.getMinutes()

            const topPosition = currentHours * 60 + currentMinutes

            return (
              <div
                className="absolute left-0 right-0 border-t-2 border-cal-now z-30 pointer-events-none"
                style={{
                  top: `${topPosition}px`,
                }}
              >
              </div>
            )
          })()}
        </div>
      </div>

      {draggingEvent && (
        <div
          className="fixed px-2 py-1 bg-black text-white rounded-md text-xs z-50 pointer-events-none"
          style={{
            left: dragOffset
              ? dragStartPosition!.x + dragOffset.x + 10
              : dragStartPosition!.x + 10,
            top: dragOffset
              ? dragStartPosition!.y + dragOffset.y + 10
              : dragStartPosition!.y + 10,
            opacity: 0.8,
          }}
        >
          {t.dragToNewPosition}
        </div>
      )}
    </div>
  )
}
