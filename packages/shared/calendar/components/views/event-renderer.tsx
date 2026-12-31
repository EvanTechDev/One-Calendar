'use client'

import type React from 'react'
import { Edit3, Bookmark, Trash2 } from 'lucide-react'
import { cn } from '@zntr/utils'
import type { CalendarEvent } from '#calendar/lib/calendar-types'
import type { ViewConfig } from '#calendar/lib/calendar-types'
import {
  EventLayoutEngine as EventLayoutEngineClass,
  layoutBoxStyle,
} from '#calendar/components/views/event-layout-engine'
import { translations } from '@zntr/i18n/calendar'
import {
  getEventAccentColor,
  getEventBackgroundColor,
} from '#calendar/lib/event-colors'

const ContextMenu = ({ children }: { children: React.ReactNode }) => (
  <>{children}</>
)
const ContextMenuTrigger = ({
  children,
}: {
  children: React.ReactNode
  asChild?: boolean
}) => <>{children}</>
const ContextMenuContent = ({
  children,
  _className,
}: {
  children: React.ReactNode
  className?: string
  _className?: string
}) => <>{children}</>
const ContextMenuItem = (_props: {
  children?: React.ReactNode
  className?: string
  onSelect?: (event: React.SyntheticEvent) => void
}) => null

interface EventRendererProps {
  event: CalendarEvent
  layout: {
    start: Date
    end: Date
    left: number
    leftOffset: number
    width: number
    widthOffset: number
    depth: number
    isMultiDay: boolean
  }
  /** Paint order; later-starting blocks are drawn over earlier ones. */
  stackIndex?: number
  config: ViewConfig
  isDark: boolean
  onEventClick: (
    event: CalendarEvent,
    anchorEl?: HTMLElement | null,
    clientX?: number,
    clientY?: number,
  ) => void
  onEditEvent?: (event: CalendarEvent) => void
  onDeleteEvent?: (event: CalendarEvent) => void
  onBookmarkEvent?: (event: CalendarEvent) => void
  onEventDragStart?: (event: CalendarEvent, e: React.MouseEvent) => void
  onEventDragEnd?: () => void
  onEventResizeStart?: (
    event: CalendarEvent,
    edge: 'start' | 'end',
    e: React.MouseEvent,
    day: Date,
    startMinutes: number,
    endMinutes: number,
  ) => void
  resizeOverride?: { startMinutes: number; endMinutes: number } | null
  suppressResizeClickRef?: React.MutableRefObject<boolean>
  isDragging?: boolean
  ignoreNextEventClickRef?: React.MutableRefObject<boolean>
  isDraggingRef?: React.MutableRefObject<boolean>
  queueIgnoreEventClick?: () => void
  showTime?: boolean
  className?: string
}

export function EventRenderer({
  event,
  layout,
  config,
  isDark,
  onEventClick,
  onEditEvent,
  onDeleteEvent,
  onBookmarkEvent,
  onEventDragStart,
  onEventDragEnd,
  onEventResizeStart,
  resizeOverride,
  suppressResizeClickRef,
  isDragging: _isDragging,
  ignoreNextEventClickRef,
  isDraggingRef,
  queueIgnoreEventClick,
  showTime = true,
  className: _className,
  stackIndex = 0,
}: EventRendererProps) {
  if (!config) return null
  const layoutEngine = EventLayoutEngineClass.create(config)
  const t = translations[config.language.code as keyof typeof translations]

  const menuLabels = {
    edit: t.edit,
    bookmark: t.bookmark,
    delete: t.delete,
  }

  const startMinutes = layout.start.getHours() * 60 + layout.start.getMinutes()
  const endMinutes = layout.end.getHours() * 60 + layout.end.getMinutes()
  const isResizing = resizeOverride !== undefined && resizeOverride !== null
  const displayStart = isResizing
    ? Math.min(resizeOverride.startMinutes, resizeOverride.endMinutes)
    : startMinutes
  const displayEnd = isResizing
    ? Math.max(resizeOverride.startMinutes, resizeOverride.endMinutes)
    : endMinutes
  const duration = displayEnd - displayStart

  const displayStartDate = new Date(layout.start)
  displayStartDate.setHours(0, displayStart, 0, 0)
  const displayEndDate = new Date(layout.start)
  displayEndDate.setHours(0, displayEnd, 0, 0)

  const minHeight = 20
  const height = Math.max(duration, minHeight)

  const { left, width } = layoutBoxStyle(layout, 8)
  const isCompact = layout.width < 0.5 || height < 40

  const canResize =
    !event.viewOnly &&
    !layout.isMultiDay &&
    showTime &&
    endMinutes >= startMinutes

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (ignoreNextEventClickRef?.current) return
    if (suppressResizeClickRef?.current) return
    if (!isDraggingRef?.current) {
      onEventClick(event, e.currentTarget as HTMLElement, e.clientX, e.clientY)
    }
  }

  const handleMouseDown = (e: React.MouseEvent) => {
    onEventDragStart?.(event, e)
  }

  const handleMouseUp = () => {
    onEventDragEnd?.()
  }

  const handleMouseLeave = () => {
    onEventDragEnd?.()
  }

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    queueIgnoreEventClick?.()
  }

  return (
    <ContextMenu key={event.id}>
      <ContextMenuTrigger asChild>
        <div
          data-event-id={event.id}
          className={cn(
            'absolute cursor-pointer overflow-hidden rounded-md ring-1 ring-black/[0.04] ring-inset dark:ring-white/[0.05]',
            isCompact ? 'px-1.5 py-1 text-xs' : 'p-2 text-sm',
            event.color,
            _className,
          )}
          style={{
            top: `${displayStart}px`,
            height: `${height}px`,
            backgroundColor: getEventBackgroundColor(event.color, isDark),
            width,
            left,
            // Stay under the current-time line (z-30).
            zIndex: Math.min(stackIndex + 1, 29),
          }}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onContextMenu={handleContextMenu}
          onClick={handleClick}
        >
          {canResize && (
            <>
              <div
                className="absolute top-0 right-0 left-0 z-10 h-1.5 cursor-ns-resize rounded-t-md"
                onMouseDown={(e) =>
                  onEventResizeStart?.(
                    event,
                    'start',
                    e,
                    layout.start,
                    startMinutes,
                    endMinutes,
                  )
                }
              />
              <div
                className="absolute bottom-0 left-0 right-0 z-10 h-1.5 cursor-ns-resize rounded-b-md"
                onMouseDown={(e) =>
                  onEventResizeStart?.(
                    event,
                    'end',
                    e,
                    layout.start,
                    startMinutes,
                    endMinutes,
                  )
                }
              />
            </>
          )}
          <div
            className={cn('absolute left-0 top-0 h-full w-[3px] rounded-l-[5px]')}
            style={{ backgroundColor: getEventAccentColor(event.color) }}
          />
          <div className="pl-1">
            <div
              className="font-medium leading-tight break-words"
              style={{
                color: getEventAccentColor(event.color),
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: Math.max(1, Math.floor((height - 8) / 16)),
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {event.title}
            </div>
            {showTime && height >= 40 && (
              <div
                className="text-xs truncate"
                style={{ color: getEventAccentColor(event.color) }}
              >
                {layoutEngine.formatHourMinute(
                  displayStartDate.getHours(),
                  displayStartDate.getMinutes(),
                )}{' '}
                -{' '}
                {layoutEngine.formatHourMinute(
                  displayEndDate.getHours(),
                  displayEndDate.getMinutes(),
                )}
              </div>
            )}
          </div>
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent className="w-40">
        <ContextMenuItem
          onSelect={(e) => {
            e.preventDefault()
            e.stopPropagation()
            queueIgnoreEventClick?.()
            onEditEvent?.(event)
          }}
        >
          <Edit3 className="mr-2 h-4 w-4" />
          {menuLabels.edit}
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={(e) => {
            e.preventDefault()
            e.stopPropagation()
            queueIgnoreEventClick?.()
            onBookmarkEvent?.(event)
          }}
        >
          <Bookmark className="mr-2 h-4 w-4" />
          {menuLabels.bookmark}
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={(e) => {
            e.preventDefault()
            e.stopPropagation()
            queueIgnoreEventClick?.()
            onDeleteEvent?.(event)
          }}
          className="text-red-600"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          {menuLabels.delete}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

interface AllDayEventRendererProps {
  event: CalendarEvent
  index: number
  config: ViewConfig
  isDark: boolean
  onEventClick: (
    event: CalendarEvent,
    anchorEl?: HTMLElement | null,
    clientX?: number,
    clientY?: number,
  ) => void
  onEditEvent?: (event: CalendarEvent) => void
  onDeleteEvent?: (event: CalendarEvent) => void
  onBookmarkEvent?: (event: CalendarEvent) => void
  onEventDragStart?: (event: CalendarEvent, e: React.MouseEvent) => void
  onEventDragEnd?: () => void
  isDragging?: boolean
  ignoreNextEventClickRef?: React.MutableRefObject<boolean>
  isDraggingRef?: React.MutableRefObject<boolean>
  queueIgnoreEventClick?: () => void
  eventSpacing?: number
  className?: string
}

export function AllDayEventRenderer({
  event,
  index,
  config,
  isDark,
  onEventClick,
  onEditEvent,
  onDeleteEvent,
  onBookmarkEvent,
  onEventDragStart,
  onEventDragEnd,
  isDragging: _isDragging,
  ignoreNextEventClickRef,
  isDraggingRef,
  queueIgnoreEventClick,
  eventSpacing = 3,
  className,
}: AllDayEventRendererProps) {
  if (!config) return null
  const t = translations[config.language.code as keyof typeof translations]

  const menuLabels = {
    edit: t.edit,
    bookmark: t.bookmark,
    delete: t.delete,
  }

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (ignoreNextEventClickRef?.current) return
    if (!isDraggingRef?.current) {
      onEventClick(event, e.currentTarget as HTMLElement, e.clientX, e.clientY)
    }
  }

  const handleMouseDown = (e: React.MouseEvent) => {
    onEventDragStart?.(event, e)
  }

  const handleMouseUp = () => {
    onEventDragEnd?.()
  }

  const handleMouseLeave = () => {
    onEventDragEnd?.()
  }

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    queueIgnoreEventClick?.()
  }

  return (
    <ContextMenu key={`allday-${event.id}`}>
      <ContextMenuTrigger asChild>
        <div
          data-event-id={event.id}
          className={cn(
            'relative rounded-md p-1 text-xs cursor-pointer overflow-hidden',
            event.color,
            className,
          )}
          style={{
            height: '20px',
            top: index * (20 + eventSpacing) + 'px',
            position: 'absolute',
            left: '0',
            right: '0',
            opacity: isDark ? 1 : 0.9,
            backgroundColor: getEventBackgroundColor(event.color, isDark),
            zIndex: 10 + index,
          }}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onContextMenu={handleContextMenu}
          onClick={handleClick}
        >
          <div
            className={cn('absolute left-0 top-0 h-full w-[3px] rounded-l-[5px]')}
            style={{ backgroundColor: getEventAccentColor(event.color) }}
          />
          <div
            className="pl-1.5 truncate"
            style={{ color: getEventAccentColor(event.color) }}
          >
            {event.title}
          </div>
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent className="w-40">
        <ContextMenuItem
          onSelect={(e) => {
            e.preventDefault()
            e.stopPropagation()
            queueIgnoreEventClick?.()
            onEditEvent?.(event)
          }}
        >
          <Edit3 className="mr-2 h-4 w-4" />
          {menuLabels.edit}
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={(e) => {
            e.preventDefault()
            e.stopPropagation()
            queueIgnoreEventClick?.()
            onBookmarkEvent?.(event)
          }}
        >
          <Bookmark className="mr-2 h-4 w-4" />
          {menuLabels.bookmark}
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={(e) => {
            e.preventDefault()
            e.stopPropagation()
            queueIgnoreEventClick?.()
            onDeleteEvent?.(event)
          }}
          className="text-red-600"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          {menuLabels.delete}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
