'use client'

import { useCalendarHost } from '@zntr/shared/calendar/host'
import { useCalendarConnection } from '../connection-boundary'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zntr/ui/select'
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from '@zntr/ui/popover'
import { createPortal } from 'react-dom'
import { RemoveScroll } from 'react-remove-scroll'
import {
  useLiveAnchorRect,
  pickPopoverSide,
  buildAnchorStyle,
} from '#calendar/hooks/use-anchored-popover'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@zntr/ui/alert-dialog'
import { RadioGroup, RadioGroupItem } from '@zntr/ui/radio-group'
import { addDays, format, getHours, getMinutes, set } from 'date-fns'
import { X } from 'lucide-react'
import { translations } from '@zntr/i18n/calendar'
import { useCalendar } from '#calendar/components/providers/calendar-context'
import { requestNotificationPermission } from '#calendar/lib/notifications'
import { Checkbox } from '@zntr/ui/checkbox'
import { Textarea } from '@zntr/ui/textarea'
import { Calendar } from '@zntr/ui/date-picker'
import { Button } from '@zntr/ui/button'
import { Input } from '@zntr/ui/input'
import { Label } from '@zntr/ui/label'
import { useState, useEffect, useRef } from 'react'
import { isEmail } from '#calendar/lib/email'
import { toast } from 'sonner'
import { cn } from '@zntr/utils'
import { uuid } from '#calendar/lib/uuid'
import type { CalendarEvent } from '#calendar/lib/calendar-types'
import { fromCalendarDate, toCalendarDate } from '#calendar/lib/zoned-date'
import {
  EVENT_COLOR_OPTIONS,
  CALENDAR_COLOR_TO_EVENT_COLOR,
  EVENT_BG_TO_ACCENT,
  getCategoryAccentColor,
  getEventAccentColor,
} from '#calendar/lib/event-colors'
import {
  describeRecurrence,
  emptyRruleParts,
  parseWeekdayToken,
  rruleFromParts,
  rruleToParts,
  toRfcStamp,
  parseRfcStamp,
  type RruleParts,
} from '#calendar/lib/recurrence'
import type { ViewConfig } from '#calendar/lib/calendar-types'
import { EventMeetingField } from '#calendar/components/event/event-meeting-field'

import { AssistantIcon } from '#calendar/components/ai/assistant-icon'
import { useEventMeetingDraft } from '#calendar/hooks/use-event-meeting-draft'
import type { ParsedEventDraft } from '@zntr/agent/parse'

/**
 * Build-time flag from next.config.ts (GROQ_API_KEY present). The
 * natural-language quick-create — Enter in the title field — only exists
 * on AI deployments; everywhere else Enter keeps its default behavior.
 */
const AI_ENABLED = process.env.NEXT_PUBLIC_AI_ENABLED === '1'

const hourOptions = Array.from({ length: 24 }, (_, i) => ({
  value: i.toString().padStart(2, '0'),
  label: i.toString().padStart(2, '0'),
}))

const minuteOptions = Array.from({ length: 12 }, (_, i) => ({
  value: (i * 5).toString().padStart(2, '0'),
  label: (i * 5).toString().padStart(2, '0'),
}))

/**
 * Sentinel for the reminder select's "no reminder" option. A Select needs a
 * non-empty string value, so null cannot be used directly.
 */
const NO_REMINDER = 'none'

/** Reminder values the select offers directly; anything else is "custom". */
const PRESET_REMINDER_MINUTES = [0, 5, 15, 30, 60]

/** An inset list: rows share one rounded surface, split by hairlines. */
const GROUP = 'divide-y divide-border/70 rounded-xl bg-muted/50'
const ROW = 'flex min-h-11 items-center justify-between gap-3 px-3 py-1.5'
const ROW_LABEL = 'shrink-0 select-none font-normal'
/** Borderless controls, so the row is the field. */
const ROW_INPUT =
  'min-w-0 flex-1 border-0 bg-transparent px-1 text-right focus-visible:ring-2 dark:bg-transparent'
const ROW_SELECT =
  'min-w-0 border-0 bg-transparent px-2 hover:bg-background/70 dark:bg-transparent'
const PILL =
  'h-8 border-0 bg-background px-2.5 font-normal tabular-nums shadow-xs dark:bg-input/40'
const CHECK = 'size-5 rounded-full'

/** Two or three exclusive choices drawn as one segmented control. */
const SEGMENT =
  'h-7 min-w-0 rounded-md px-2 text-xs aria-pressed:bg-background aria-pressed:shadow-xs dark:aria-pressed:bg-input/60'

interface EventEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onEventAdd: (event: CalendarEvent) => void
  onEventUpdate: (
    event: CalendarEvent,
    applyTo?: 'single' | 'following' | 'all',
  ) => void
  onEventDelete: (
    eventId: string,
    applyTo?: 'single' | 'following' | 'all',
  ) => void
  onInvitesAdded: (
    eventId: string,
    emails: string[],
    /** Which occurrences the new participants apply to. */
    scope?: 'single' | 'following' | 'all',
  ) => void
  initialDate: Date
  initialEndDate?: Date | null
  /**
   * Open the create form as an all-day event on the start date.
   *
   * For the month grid's empty-cell click, which has no time axis to read a
   * time from. Nothing else passes it: day and week views have an axis and
   * give a time.
   */
  initialIsAllDay?: boolean
  /**
   * Live draft range while creating. Fired whenever the editor's start/end
   * date-time fields change, so the views can keep the selection box
   * (CORE-191) in sync with what the user is typing. Not fired when editing
   * an existing event.
   */
  onDraftRangeChange?: (
    range: { start: Date; end: Date; isAllDay?: boolean } | null,
  ) => void
  /**
   * True when the editor is replacing the preview popover at the same
   * anchor. The preview unmounts instantly (no exit animation), so playing
   * the editor's zoom-in entrance reads as a flash; appearing in place makes
   * the hand-off look like one panel swapping content.
   */
  replacesPreview?: boolean
  event: CalendarEvent | null
  config: ViewConfig
  /**
   * Where the editor points. For an existing event this is the event block;
   * for drag-to-create it is the blue selection box, which the views keep on
   * screen while the editor is open exactly so it can be anchored to
   * (CORE-191). Resolution mirrors the event preview.
   */
  anchorRect?: DOMRect | null
  anchorElement?: HTMLElement | null
  scrollContainerRef?: React.RefObject<HTMLElement | null>
}

interface TimeInput {
  hours: string
  minutes: string
  rawInput: string
  isCustomInput: boolean
}

/**
 * Every field an AI parse can touch, snapshotted before the request so the
 * success toast's Undo can put the draft back exactly as it was.
 */
interface AiDraftSnapshot {
  title: string
  isAllDay: boolean
  startDate: Date
  endDate: Date
  startTime: TimeInput
  endTime: TimeInput
  selectedCalendar: string
  color: string
  location: string
  description: string
  recurrenceEnabled: boolean
  recFreq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
  recInterval: number
  recEndMode: 'never' | 'count' | 'until'
  recCount: number
  recUntil: Date
  recWeeklyDays: string[]
  recMonthlyMode: 'day' | 'weekday'
  recMonthlyDay: number
  recMonthlyWeek: number
  recMonthlyWeekday: string
  recYearlyMonth: number
  recYearlyDay: number
}

export default function EventEditor({
  open,
  onOpenChange,
  onEventAdd,
  onEventUpdate,
  onEventDelete,
  onInvitesAdded,
  initialDate,
  initialEndDate,
  initialIsAllDay,
  onDraftRangeChange,
  replacesPreview = false,
  event,
  config,
  anchorRect = null,
  anchorElement,
  scrollContainerRef,
}: EventEditorProps) {
  const { request, requestNotifications } = useCalendarHost()
  const { readOnly } = useCalendarConnection()
  if (!config) return null
  const { calendars, events } = useCalendar()

  // Anchor resolution shared with the event preview, so editing and
  // previewing position identically (CORE-191). Editing an existing event
  // re-anchors to its block; creating anchors to the selection box the views
  // keep rendered while this editor is open.
  const effectiveAnchorRect = useLiveAnchorRect({
    open,
    anchorElement,
    anchorSelector: event
      ? `[data-event-id="${CSS.escape(event.id)}"]`
      : '[data-create-selection]',
    anchorRect,
    scrollContainerRef,
    // Creating anchors to an element the user did not click (the
    // highlighted day/range), which may be scrolled out of view — in the
    // month/year grids especially. Editing anchors to the block the user
    // just clicked, which is visible by definition.
    scrollIntoViewOnOpen: !event,
  })
  const popoverSide = pickPopoverSide(effectiveAnchorRect, 460, 620)
  const anchorStyle = buildAnchorStyle(
    effectiveAnchorRect,
    popoverSide,
    scrollContainerRef?.current,
  )

  const [participants, setParticipants] = useState('')
  const [customNotificationTime, setCustomNotificationTime] = useState('10')
  const [selectedCalendar, setSelectedCalendar] = useState('')
  const [notification, setNotification] = useState(NO_REMINDER)
  const [emailReminder, setEmailReminder] = useState(false)
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  /**
   * The id a NEW event will be saved under, decided when the editor opens
   * rather than at submit time.
   *
   * A Meeting attaches to an event id and nothing else (ADR-0019), and the
   * organiser can now create one before saving — so the id has to exist before
   * the save does. Regenerated per draft session, so two consecutive drafts
   * never share a row.
   */
  const [draftEventId, setDraftEventId] = useState(() => uuid())
  /**
   * A Series carries its Meeting on the master row (ADR-0019), so editing an
   * occurrence still targets the series. A draft targets the id it will save as.
   */
  const meetingEventId = event ? (event.seriesId ?? event.id) : draftEventId
  /**
   * The Meeting already on the event, carried in the event payload rather than
   * fetched here — see the events route's `meetingsForEvents`.
   */
  const savedMeeting = event?.meeting ?? null
  /**
   * "Add Zentra Meet" creates the room immediately. Owned here, not in the
   * field: the field unmounts with the popover, so the state that decides
   * whether an unsaved room gets cleaned up would die with the very close it
   * has to react to.
   */
  const meetingDraft = useEventMeetingDraft(
    meetingEventId,
    savedMeeting,
    !event,
    open,
  )
  const [title, setTitle] = useState('')
  const [color, setColor] = useState(EVENT_COLOR_OPTIONS[0].value)

  const [isAllDay, setIsAllDay] = useState(false)
  const [endTimeError, setEndTimeError] = useState(false)
  const [startTimeError, setStartTimeError] = useState(false)
  const [participantError, setParticipantError] = useState('')
  const [endDateOpen, setEndDateOpen] = useState(false)
  const [startDateOpen, setStartDateOpen] = useState(false)
  const [endTimeOpen, setEndTimeOpen] = useState(false)
  const [startTimeOpen, setStartTimeOpen] = useState(false)

  const [recurrenceEnabled, setRecurrenceEnabled] = useState(false)
  const [applyTo, setApplyTo] = useState<'single' | 'following' | 'all'>('all')
  const [saveScopeOpen, setSaveScopeOpen] = useState(false)
  const [saveScope, setSaveScope] = useState<'single' | 'following' | 'all'>(
    'single',
  )
  /**
   * Which occurrences newly added participants apply to. Chosen independently
   * of the event's own scope — moving just this occurrence while inviting
   * someone to the whole series is legitimate. See
   * ADR-0007 (participant scope follows the same rules as event scope).
   */
  const [participantScope, setParticipantScope] = useState<
    'single' | 'following' | 'all'
  >('single')
  const [pendingScopeSubmit, setPendingScopeSubmit] = useState<{
    eventData: CalendarEvent
    emails: string[]
    /** Participants not already invited, so the radio group only shows when relevant. */
    newEmails: string[]
  } | null>(null)
  // "All events" is only offered on the series' first occurrence. A raw
  // master row (imported/duplicated events pushed into the store directly)
  // IS the series root, so "all" stays allowed there; an expanded instance
  // needs the isFirstInstance marker from the server/engine expansion.
  const isRawMasterTarget =
    !!event?.rrule && !event?.seriesId && !event?.recurrenceId
  const canAllScope =
    !!event && (isRawMasterTarget || event.isFirstInstance === true)
  const [recFreq, setRecFreq] = useState<
    'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
  >('WEEKLY')
  const [recInterval, setRecInterval] = useState(1)
  const [recEndMode, setRecEndMode] = useState<'never' | 'count' | 'until'>(
    'never',
  )
  const [recCount, setRecCount] = useState(10)
  const [recUntil, setRecUntil] = useState<Date>(() => addDays(new Date(), 365))
  const [recWeeklyDays, setRecWeeklyDays] = useState<string[]>([])
  const [recMonthlyMode, setRecMonthlyMode] = useState<'day' | 'weekday'>('day')
  const [recMonthlyDay, setRecMonthlyDay] = useState(1)
  const [recMonthlyWeek, setRecMonthlyWeek] = useState(1)
  const [recMonthlyWeekday, setRecMonthlyWeekday] = useState('MO')
  const [recYearlyMonth, setRecYearlyMonth] = useState(1)
  const [recYearlyDay, setRecYearlyDay] = useState(1)

  const [startDate, setStartDate] = useState(initialDate)
  const [endDate, setEndDate] = useState(initialDate)
  const [startTime, setStartTime] = useState<TimeInput>({
    hours: '00',
    minutes: '00',
    rawInput: '',
    isCustomInput: false,
  })
  const [endTime, setEndTime] = useState<TimeInput>({
    hours: '00',
    minutes: '30',
    rawInput: '',
    isCustomInput: false,
  })

  const calendarSelectValue =
    selectedCalendar || (calendars.length > 0 ? '__uncategorized__' : '')
  const languageCode = config.language.code as keyof typeof translations
  const t = translations[languageCode]

  const getEventColorByCalendarId = (calendarId: string) => {
    const calendar = calendars.find((item) => item.id === calendarId)
    if (!calendar) return EVENT_COLOR_OPTIONS[0].value
    return (
      CALENDAR_COLOR_TO_EVENT_COLOR[calendar.color] ??
      EVENT_COLOR_OPTIONS[0].value
    )
  }

  const combineDateTime = (date: Date, timeInput: TimeInput): Date => {
    if (timeInput.isCustomInput && timeInput.rawInput) {
      const timeParts = timeInput.rawInput.split(':')
      if (timeParts.length === 2) {
        const hours = parseInt(timeParts[0], 10)
        const minutes = parseInt(timeParts[1], 10)

        if (
          !isNaN(hours) &&
          !isNaN(minutes) &&
          hours >= 0 &&
          hours < 24 &&
          minutes >= 0 &&
          minutes < 60
        ) {
          return set(new Date(date), {
            hours,
            minutes,
            seconds: 0,
            milliseconds: 0,
          })
        }
      }

      return set(new Date(date), {
        hours: parseInt(timeInput.hours, 10),
        minutes: parseInt(timeInput.minutes, 10),
        seconds: 0,
        milliseconds: 0,
      })
    }

    return set(new Date(date), {
      hours: parseInt(timeInput.hours, 10),
      minutes: parseInt(timeInput.minutes, 10),
      seconds: 0,
      milliseconds: 0,
    })
  }

  const getFullStartDate = () => combineDateTime(startDate, startTime)
  const getFullEndDate = () => combineDateTime(endDate, endTime)
  const draftTimezone = useRef(config.timezone)
  // Keep an unchanged endpoint's precise instant (including the later side of
  // a DST fold). A wall clock alone cannot distinguish the two 01:30s.
  const readTimedInstant = (
    wall: Date,
    original?: Date | null,
    timeZone = draftTimezone.current,
  ) => {
    if (
      original &&
      format(toCalendarDate(original, timeZone), 'yyyy-MM-dd HH:mm') ===
        format(wall, 'yyyy-MM-dd HH:mm')
    )
      return new Date(original)
    return fromCalendarDate(wall, timeZone)
  }
  const startInstant = () =>
    readTimedInstant(
      getFullStartDate(),
      event?.isAllDay ? null : (event?.startDate ?? initialDate),
    )
  const endInstant = () =>
    readTimedInstant(
      getFullEndDate(),
      event?.isAllDay ? null : (event?.endDate ?? initialEndDate),
    )

  // Keep the views' selection box in sync with the editor's draft range
  // while creating (CORE-191). All-day drafts span whole days; timed drafts
  // use the combined date+time fields. Invalid or inverted input is passed
  // through — the views clamp per day and simply skip days they don't show.
  useEffect(() => {
    if (!onDraftRangeChange) return
    if (draftTimezone.current !== config.timezone) return
    if (!open || event) {
      onDraftRangeChange(null)
      return
    }

    let start = combineDateTime(startDate, startTime)
    let end = combineDateTime(endDate, endTime)
    if (isAllDay) {
      start = set(new Date(startDate), {
        hours: 0,
        minutes: 0,
        seconds: 0,
        milliseconds: 0,
      })
      end = set(new Date(endDate), {
        hours: 23,
        minutes: 59,
        seconds: 0,
        milliseconds: 0,
      })
    } else {
      start = startInstant()
      end = endInstant()
    }
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return

    onDraftRangeChange({ start, end, isAllDay })
    // combineDateTime is stable in behavior; deps below cover its inputs.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    event,
    startDate,
    endDate,
    startTime,
    endTime,
    isAllDay,
    config.timezone,
  ])

  const validateTimeFormat = (input: string): boolean => {
    if (!input) return false

    const timeParts = input.split(':')
    if (timeParts.length !== 2) return false

    const hours = parseInt(timeParts[0], 10)
    const minutes = parseInt(timeParts[1], 10)

    return (
      !isNaN(hours) &&
      !isNaN(minutes) &&
      hours >= 0 &&
      hours < 24 &&
      minutes >= 0 &&
      minutes < 60
    )
  }

  const handleStartTimeInput = (input: string) => {
    setStartTime((prev) => ({
      ...prev,
      rawInput: input,
      isCustomInput: true,
    }))

    if (input === '' || validateTimeFormat(input)) {
      setStartTimeError(false)
    } else {
      setStartTimeError(true)
    }
  }

  const handleEndTimeInput = (input: string) => {
    setEndTime((prev) => ({
      ...prev,
      rawInput: input,
      isCustomInput: true,
    }))

    if (input === '' || validateTimeFormat(input)) {
      setEndTimeError(false)
    } else {
      setEndTimeError(true)
    }
  }

  const extractTimeFromDate = (date: Date): TimeInput => {
    return {
      hours: getHours(date).toString().padStart(2, '0'),
      minutes: getMinutes(date).toString().padStart(2, '0'),
      rawInput: format(date, 'HH:mm'),
      isCustomInput: false,
    }
  }

  const [isAiParsing, setIsAiParsing] = useState(false)
  const aiParseAbortRef = useRef<AbortController | null>(null)

  // Closing the popover mid-parse abandons the request: the draft it would
  // have filled no longer exists, and there is nobody to toast at.
  useEffect(() => {
    if (!open) aiParseAbortRef.current?.abort()
  }, [open])

  const takeAiSnapshot = (): AiDraftSnapshot => ({
    title,
    isAllDay,
    startDate,
    endDate,
    startTime,
    endTime,
    selectedCalendar,
    color,
    location,
    description,
    recurrenceEnabled,
    recFreq,
    recInterval,
    recEndMode,
    recCount,
    recUntil,
    recWeeklyDays,
    recMonthlyMode,
    recMonthlyDay,
    recMonthlyWeek,
    recMonthlyWeekday,
    recYearlyMonth,
    recYearlyDay,
  })

  const restoreAiSnapshot = (snapshot: AiDraftSnapshot) => {
    setTitle(snapshot.title)
    setIsAllDay(snapshot.isAllDay)
    setStartDate(snapshot.startDate)
    setEndDate(snapshot.endDate)
    setStartTime(snapshot.startTime)
    setEndTime(snapshot.endTime)
    setSelectedCalendar(snapshot.selectedCalendar)
    setColor(snapshot.color)
    setLocation(snapshot.location)
    setDescription(snapshot.description)
    setRecurrenceEnabled(snapshot.recurrenceEnabled)
    setRecFreq(snapshot.recFreq)
    setRecInterval(snapshot.recInterval)
    setRecEndMode(snapshot.recEndMode)
    setRecCount(snapshot.recCount)
    setRecUntil(snapshot.recUntil)
    setRecWeeklyDays(snapshot.recWeeklyDays)
    setRecMonthlyMode(snapshot.recMonthlyMode)
    setRecMonthlyDay(snapshot.recMonthlyDay)
    setRecMonthlyWeek(snapshot.recMonthlyWeek)
    setRecMonthlyWeekday(snapshot.recMonthlyWeekday)
    setRecYearlyMonth(snapshot.recYearlyMonth)
    setRecYearlyDay(snapshot.recYearlyDay)
    setStartTimeError(false)
    setEndTimeError(false)
  }

  /**
   * Apply a sparse parsed draft: absent fields stay exactly as the user
   * had them ("tomorrow 6pm" moves the event; it must not silently stretch
   * it — an omitted end preserves the draft's current duration). Invalid
   * values are dropped per-field rather than failing the whole parse, the
   * same degradation the server applies.
   */
  const applyParsedEvent = (parsed: ParsedEventDraft) => {
    if (parsed.title) setTitle(parsed.title)

    const parsedIsAllDay = parsed.isAllDay ?? isAllDay
    const displayDate = (date: Date) =>
      parsedIsAllDay ? date : toCalendarDate(date, draftTimezone.current)
    const parsedStart = parsed.start ? new Date(parsed.start) : null
    if (parsedStart && !isNaN(parsedStart.getTime())) {
      const duration = isAllDay
        ? getFullEndDate().getTime() - getFullStartDate().getTime()
        : endInstant().getTime() - startInstant().getTime()
      setStartDate(displayDate(parsedStart))
      setStartTime(extractTimeFromDate(displayDate(parsedStart)))
      const parsedEnd = parsed.end ? new Date(parsed.end) : null
      const shiftedEnd =
        parsedEnd && !isNaN(parsedEnd.getTime())
          ? parsedEnd
          : duration > 0
            ? new Date(parsedStart.getTime() + duration)
            : null
      if (shiftedEnd) {
        setEndDate(displayDate(shiftedEnd))
        setEndTime(extractTimeFromDate(displayDate(shiftedEnd)))
      }
    } else if (parsed.end) {
      const parsedEnd = new Date(parsed.end)
      if (!isNaN(parsedEnd.getTime())) {
        setEndDate(displayDate(parsedEnd))
        setEndTime(extractTimeFromDate(displayDate(parsedEnd)))
      }
    }
    setStartTimeError(false)
    setEndTimeError(false)

    if (parsed.isAllDay !== undefined) {
      setIsAllDay(parsed.isAllDay)
      if (parsed.isAllDay) {
        setStartTime({
          hours: '00',
          minutes: '00',
          rawInput: '00:00',
          isCustomInput: false,
        })
        setEndTime({
          hours: '23',
          minutes: '59',
          rawInput: '23:59',
          isCustomInput: false,
        })
      }
    }

    if (parsed.location) setLocation(parsed.location)
    if (parsed.description) setDescription(parsed.description)

    // Category first (it implies a color, same as picking one by hand),
    // then an explicitly stated color wins over the category's default.
    if (
      parsed.categoryId &&
      calendars.some((c) => c.id === parsed.categoryId)
    ) {
      setSelectedCalendar(parsed.categoryId)
      setColor(getEventColorByCalendarId(parsed.categoryId))
    }
    if (parsed.color) {
      const hex = parsed.color.toLowerCase()
      const option = EVENT_COLOR_OPTIONS.find(
        (o) => EVENT_BG_TO_ACCENT[o.value]?.toLowerCase() === hex,
      )
      if (option) setColor(option.value)
    }

    if (parsed.rrule) {
      try {
        const parts = rruleToParts(parsed.rrule)
        setRecurrenceEnabled(true)
        setRecFreq(parts.freq)
        setRecInterval(parts.interval || 1)
        // The editor works on bare day names; ordinal prefixes ("2MO") are
        // carried by the monthly-weekday controls instead.
        setRecWeeklyDays(
          (parts.byweekday ?? [])
            .map((token) => parseWeekdayToken(token)?.day)
            .filter((day): day is string => day !== undefined),
        )
        const firstWeekdayToken = parts.byweekday?.[0]
        const firstWeekday = firstWeekdayToken
          ? parseWeekdayToken(firstWeekdayToken)
          : null
        const setPos = parts.bysetpos?.[0] ?? firstWeekday?.ordinal ?? null
        setRecMonthlyMode(
          parts.byweekday && setPos !== null ? 'weekday' : 'day',
        )
        setRecMonthlyWeek(setPos ?? 1)
        setRecMonthlyWeekday(firstWeekday?.day ?? 'MO')
        const anchor =
          parsedStart && !isNaN(parsedStart.getTime())
            ? displayDate(parsedStart)
            : startDate
        setRecMonthlyDay(parts.bymonthday?.[0] ?? anchor.getDate())
        setRecYearlyDay(parts.bymonthday?.[0] ?? anchor.getDate())
        setRecYearlyMonth(parts.bymonth?.[0] ?? anchor.getMonth() + 1)
        if (parts.until) {
          setRecEndMode('until')
          setRecUntil(parseRfcStamp(parts.until).date)
        } else if (parts.count !== null) {
          setRecEndMode('count')
          setRecCount(parts.count)
        } else {
          setRecEndMode('never')
        }
      } catch {
        // Field-level degradation, client side: an rrule that survived the
        // server's regex but breaks the full parser is dropped, not fatal.
      }
    }
  }

  /**
   * Natural-language quick-create: send the title text to the parse route
   * and let the model pre-fill the popover. The title input is NOT cleared
   * while parsing — on any failure the user's text is simply still there.
   */
  const runAiParse = async () => {
    const text = title.trim()
    if (!text || isAiParsing) return

    const snapshot = takeAiSnapshot()
    const controller = new AbortController()
    aiParseAbortRef.current?.abort()
    aiParseAbortRef.current = controller
    setIsAiParsing(true)
    try {
      const response = await request('/api/agent/parse-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      })
      if (!response.ok) {
        toast.error(
          response.status === 429 ? t.aiParseRateLimited : t.aiParseError,
        )
        return
      }
      const data = (await response.json()) as { event?: ParsedEventDraft }
      if (!data.event) {
        toast.error(t.aiParseError)
        return
      }
      applyParsedEvent(data.event)
      toast.success(t.aiParseApplied, {
        action: {
          label: t.undo,
          onClick: () => restoreAiSnapshot(snapshot),
        },
      })
    } catch (error) {
      // Popover closed or a second Enter superseded this request — silent.
      if (error instanceof DOMException && error.name === 'AbortError') return
      toast.error(t.aiParseError)
    } finally {
      if (aiParseAbortRef.current === controller) {
        aiParseAbortRef.current = null
        setIsAiParsing(false)
      }
    }
  }

  /**
   * Enter in the title field (create mode, AI deployments only) triggers
   * the quick-create parse. Plain Enter is the gesture again — the field
   * sits OUTSIDE the editor's <form> (see the JSX), so there is no form
   * owner and therefore no implicit submission left for Enter to mean.
   *
   * preventDefault comes BEFORE every bail-out on purpose. It is belt and
   * braces now rather than the fix: it stops any browser that decides to
   * synthesize a submit anyway, and it stops Enter from doing whatever it
   * likes to a focused input elsewhere. The isComposing guard matters for
   * IME users (Chinese/Japanese — the primary audience for this feature):
   * Enter first confirms the composition candidate and must not parse.
   */
  const handleTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (event || !AI_ENABLED) return
    if (e.nativeEvent.isComposing) return
    void runAiParse()
  }

  useEffect(() => {
    if (open) {
      draftTimezone.current = config.timezone
      if (event) {
        setTitle(event.title)
        setIsAllDay(event.isAllDay)

        const startDateObj = event.isAllDay
          ? new Date(event.startDate)
          : toCalendarDate(new Date(event.startDate), config.timezone)
        const endDateObj = event.isAllDay
          ? new Date(
              Math.max(event.startDate.getTime(), event.endDate.getTime() - 1),
            )
          : toCalendarDate(new Date(event.endDate), config.timezone)

        setStartDate(startDateObj)
        setEndDate(endDateObj)
        setStartTime(extractTimeFromDate(startDateObj))
        setEndTime(extractTimeFromDate(endDateObj))

        setLocation(event.location || '')

        const existingParticipantEmails: string[] = []
        const seenEmails = new Set<string>()
        const addParticipantEmail = (email: string) => {
          const trimmed = email.trim()
          const key = trimmed.toLowerCase()
          if (trimmed && !seenEmails.has(key)) {
            seenEmails.add(key)
            existingParticipantEmails.push(trimmed)
          }
        }
        ;(event.participants ?? []).forEach(addParticipantEmail)
        ;(event.invites ?? []).forEach((invite) =>
          addParticipantEmail(invite.email),
        )
        setParticipants(existingParticipantEmails.join(', '))
        if (event.notification === null || event.notification === undefined) {
          setNotification(NO_REMINDER)
        } else if (PRESET_REMINDER_MINUTES.includes(event.notification)) {
          setNotification(event.notification.toString())
        } else {
          setNotification('custom')
          setCustomNotificationTime(event.notification.toString())
        }
        setEmailReminder(event.emailReminder === true)
        setDescription(event.description || '')
        setColor(event.color)
        setSelectedCalendar(event.calendarId || '')

        const recurring =
          !!event.rrule || !!event.seriesId || !!event.recurrenceId
        const seriesRule =
          event.rrule ??
          (event.seriesId
            ? (events.find((e) => e.id === event.seriesId)?.rrule ?? null)
            : null)
        setRecurrenceEnabled(!!seriesRule)
        setApplyTo(
          recurring
            ? event.seriesId || event.recurrenceId
              ? 'single'
              : 'all'
            : 'all',
        )
        if (seriesRule) {
          const parts = rruleToParts(seriesRule)
          setRecFreq(parts.freq)
          setRecInterval(parts.interval || 1)
          // The editor works on bare day names; ordinal prefixes ("2MO") are
          // carried by the monthly-weekday controls instead.
          setRecWeeklyDays(
            (parts.byweekday ?? [])
              .map((token) => parseWeekdayToken(token)?.day)
              .filter((day): day is string => day !== undefined),
          )
          const firstWeekdayToken = parts.byweekday?.[0]
          const firstWeekday = firstWeekdayToken
            ? parseWeekdayToken(firstWeekdayToken)
            : null
          const setPos = parts.bysetpos?.[0] ?? firstWeekday?.ordinal ?? null
          setRecMonthlyMode(
            parts.byweekday && setPos !== null ? 'weekday' : 'day',
          )
          setRecMonthlyWeek(setPos ?? 1)
          setRecMonthlyWeekday(firstWeekday?.day ?? 'MO')
          const start = startDateObj
          setRecMonthlyDay(parts.bymonthday?.[0] ?? start.getDate())
          setRecYearlyDay(parts.bymonthday?.[0] ?? start.getDate())
          setRecYearlyMonth(parts.bymonth?.[0] ?? start.getMonth() + 1)
          if (parts.until) {
            setRecEndMode('until')
            setRecUntil(parseRfcStamp(parts.until).date)
          } else if (parts.count !== null) {
            setRecEndMode('count')
            setRecCount(parts.count)
          } else {
            setRecEndMode('never')
          }
        } else {
          const start = startDateObj
          setRecMonthlyDay(start.getDate())
          setRecYearlyDay(start.getDate())
          setRecYearlyMonth(start.getMonth() + 1)
        }
      } else {
        resetForm()
        if (initialIsAllDay) {
          const allDayStart = new Date(initialDate ?? new Date())
          allDayStart.setHours(0, 0, 0, 0)
          setIsAllDay(true)
          setStartDate(allDayStart)
          // The END DATE stays on the start date. Saving an all-day event does
          // `startOfDay(endDate + 1 day)` to get the exclusive end, so
          // pointing this at tomorrow adds the day twice and the event comes
          // out two days long. The end TIME reads 23:59, which is why the form
          // looks right while the calendar disagrees.
          setEndDate(new Date(allDayStart))
          setStartTime({
            hours: '00',
            minutes: '00',
            rawInput: '00:00',
            isCustomInput: false,
          })
          setEndTime({
            hours: '23',
            minutes: '59',
            rawInput: '23:59',
            isCustomInput: false,
          })
        } else if (initialDate) {
          const dialogStartDate = toCalendarDate(initialDate, config.timezone)
          const dialogEndDate = toCalendarDate(
            initialEndDate && initialEndDate > initialDate
              ? new Date(initialEndDate)
              : new Date(initialDate.getTime() + 30 * 60000),
            config.timezone,
          )

          setStartDate(dialogStartDate)
          if (calendars.length > 0) {
            setColor(getEventColorByCalendarId(calendars[0].id))
          }
          setEndDate(dialogEndDate)

          const initialHour = getHours(dialogStartDate)
          const initialMinute = getMinutes(dialogStartDate)

          setStartTime({
            hours: initialHour.toString().padStart(2, '0'),
            minutes: initialMinute.toString().padStart(2, '0'),
            rawInput: format(dialogStartDate, 'HH:mm'),
            isCustomInput: false,
          })

          setEndTime({
            hours: getHours(dialogEndDate).toString().padStart(2, '0'),
            minutes: getMinutes(dialogEndDate).toString().padStart(2, '0'),
            rawInput: format(dialogEndDate, 'HH:mm'),
            isCustomInput: false,
          })
        }
      }
    }
  }, [event, calendars, initialDate, initialEndDate, initialIsAllDay, open])

  // Reproject the live draft without reinitializing its title, recurrence or
  // other unsaved fields. Date-only events keep their calendar dates.
  useEffect(() => {
    if (draftTimezone.current === config.timezone) return
    if (open && !isAllDay) {
      const start = toCalendarDate(startInstant(), config.timezone)
      const end = toCalendarDate(endInstant(), config.timezone)
      setStartDate(start)
      setEndDate(end)
      setStartTime(extractTimeFromDate(start))
      setEndTime(extractTimeFromDate(end))
    }
    draftTimezone.current = config.timezone
    // This effect only changes the coordinate system, not the draft itself.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [config.timezone, open, isAllDay])

  /**
   * A fresh id for each draft session, minted on CLOSE rather than on open.
   *
   * It has to be its own effect keyed only on `open`: the form-population effect
   * above re-runs whenever `initialDate` or `calendars` change while the editor
   * is open, and rotating the id there would strand a room the organiser had
   * already created against the id it was created for. Minting on close also
   * means the cleanup effect has already read the outgoing id.
   */
  useEffect(() => {
    if (!open) setDraftEventId(uuid())
  }, [open])

  const resetForm = () => {
    const instant = new Date()
    const now = toCalendarDate(instant, config.timezone)
    const thirtyMinutesLater = toCalendarDate(
      new Date(instant.getTime() + 30 * 60000),
      config.timezone,
    )

    setTitle('')
    setIsAllDay(false)
    setStartDate(now)
    setEndDate(thirtyMinutesLater)
    setStartTime(extractTimeFromDate(now))
    setEndTime(extractTimeFromDate(thirtyMinutesLater))
    setLocation('')
    setParticipants('')
    // New events default to no reminder (ADR-0003). This ran on every
    // new-event open, so leaving it at '0' would reinstate the unwanted
    // at-start chime the ADR exists to remove.
    setNotification(NO_REMINDER)
    setEmailReminder(false)
    setCustomNotificationTime('10')
    setDescription('')
    setColor(EVENT_COLOR_OPTIONS[0].value)
    setSelectedCalendar('')
    setStartTimeError(false)
    setEndTimeError(false)
    setRecurrenceEnabled(false)
    setApplyTo('all')
    setRecFreq('WEEKLY')
    setRecInterval(1)
    setRecEndMode('never')
    setRecCount(10)
    setRecUntil(addDays(new Date(), 365))
    setRecWeeklyDays([])
    setRecMonthlyMode('day')
    setRecMonthlyDay(1)
    setRecMonthlyWeek(1)
    setRecMonthlyWeekday('MO')
    setRecYearlyMonth(1)
    setRecYearlyDay(1)
  }

  const handleStartDateChange = (newDate: Date | undefined) => {
    if (!newDate) return

    setStartDate(newDate)

    const fullNewStartDate = combineDateTime(newDate, startTime)
    const fullCurrentEndDate = getFullEndDate()

    if (fullCurrentEndDate < fullNewStartDate) {
      const newEndDate = new Date(fullNewStartDate)
      newEndDate.setMinutes(newEndDate.getMinutes() + 30)

      setEndDate(newDate)
      setEndTime(extractTimeFromDate(newEndDate))
    }
  }

  const handleStartTimeChange = (hours: string, minutes: string) => {
    setStartTime({
      hours,
      minutes,
      rawInput: `${hours}:${minutes}`,
      isCustomInput: false,
    })

    const newStartDate = set(new Date(startDate), {
      hours: parseInt(hours, 10),
      minutes: parseInt(minutes, 10),
      seconds: 0,
      milliseconds: 0,
    })

    const currentEndDate = getFullEndDate()

    if (currentEndDate <= newStartDate) {
      const newEndDate = new Date(newStartDate)
      newEndDate.setMinutes(newStartDate.getMinutes() + 30)

      setEndTime(extractTimeFromDate(newEndDate))

      if (
        endDate.getDate() !== startDate.getDate() ||
        endDate.getMonth() !== startDate.getMonth() ||
        endDate.getFullYear() !== startDate.getFullYear()
      ) {
        setEndDate(startDate)
      }
    }
  }

  const validateForm = (): boolean => {
    if (startTime.isCustomInput && !validateTimeFormat(startTime.rawInput)) {
      setStartTimeError(true)
      return false
    }

    if (endTime.isCustomInput && !validateTimeFormat(endTime.rawInput)) {
      setEndTimeError(true)
      return false
    }

    const fullStartDate = isAllDay ? getFullStartDate() : startInstant()
    const fullEndDate = isAllDay ? getFullEndDate() : endInstant()

    if (fullEndDate < fullStartDate) {
      setEndTimeError(true)
      alert(t.endTimeError)
      return false
    }

    return true
  }

  /**
   * Selecting a real reminder is the user gesture we request notification
   * permission from. Asking at delivery time — from inside a timer, as the old
   * code did — is not a gesture, and browsers routinely swallow the prompt and
   * the first reminder with it.
   */
  const handleNotificationChange = (value: string) => {
    setNotification(value)
    if (value === NO_REMINDER) return
    void (requestNotifications ?? requestNotificationPermission)()
  }

  const validateParticipants = (input: string): string[] | null => {
    const emails = input
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)

    if (emails.length === 0) return []

    for (const email of emails) {
      if (!isEmail(email)) {
        setParticipantError(`Invalid email: ${email}`)
        return null
      }
    }

    if (emails.length > 20) {
      setParticipantError('Maximum 20 participants allowed')
      return null
    }

    const unique = [...new Set(emails.map((e) => e.toLowerCase()))]
    if (unique.length !== emails.length) {
      setParticipantError('Duplicate emails not allowed')
      return null
    }

    setParticipantError('')
    return emails
  }

  const isRecurringEvent =
    !!event?.rrule || !!event?.seriesId || !!event?.recurrenceId

  const seriesRule =
    event?.rrule ??
    (event?.seriesId
      ? (events.find((e) => e.id === event.seriesId)?.rrule ?? null)
      : null)

  const WEEKDAY_ORDER = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
  const weekdayOfDate = (d: Date) =>
    WEEKDAY_ORDER[d.getDay() === 0 ? 6 : d.getDay() - 1]

  /**
   * The label for a BYDAY token, from the locale's own weekday list.
   *
   * `t.weekdays` is Sunday-first (the month grid renders the same array) while
   * WEEKDAY_ORDER is Monday-first per RFC 5545, hence the rotation. Previously
   * this was Chinese characters or the raw two-letter token, so 33 locales
   * showed "MO"/"TU" — unreadable in scripts that are not Latin at all.
   */
  const weekdayLabel = (token: string) =>
    t.weekdays[(WEEKDAY_ORDER.indexOf(token) + 1) % 7] ?? token

  const buildRruleParts = (): RruleParts | null => {
    const base: RruleParts = emptyRruleParts(recFreq, recInterval)
    if (recFreq === 'WEEKLY') {
      const days =
        recWeeklyDays.length > 0
          ? [...recWeeklyDays]
          : [weekdayOfDate(startDate)]
      base.byweekday = days.sort(
        (a, b) => WEEKDAY_ORDER.indexOf(a) - WEEKDAY_ORDER.indexOf(b),
      )
    } else if (recFreq === 'MONTHLY') {
      if (recMonthlyMode === 'day') {
        base.bymonthday = [recMonthlyDay]
      } else {
        base.byweekday = [recMonthlyWeekday]
        base.bysetpos = [recMonthlyWeek]
      }
    } else if (recFreq === 'YEARLY') {
      base.bymonth = [recYearlyMonth]
      base.bymonthday = [recYearlyDay]
    }
    if (recEndMode === 'count') {
      base.count = recCount
    } else if (recEndMode === 'until') {
      base.until = toRfcStamp(recUntil, isAllDay)
    }
    return base
  }

  const rulePreview = (() => {
    if (!recurrenceEnabled || (isRecurringEvent && applyTo === 'single'))
      return null
    const parts = buildRruleParts()
    if (!parts) return null
    try {
      return describeRecurrence(rruleFromParts(parts), languageCode)
    } catch {
      return null
    }
  })()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    if (readOnly) return
    if (!validateForm()) {
      return
    }

    const participantEmails = validateParticipants(participants)
    if (participantEmails === null) {
      return
    }

    // "None" means no reminder at all. A custom value that fails to parse is
    // also no reminder — never fall back to 0, which would silently mean
    // "remind at the event's start".
    let notificationMinutes: number | null = null
    if (notification === 'custom') {
      const parsed = Number.parseInt(customNotificationTime, 10)
      notificationMinutes =
        Number.isFinite(parsed) && parsed >= 0 ? parsed : null
    } else if (notification !== NO_REMINDER) {
      const parsed = Number.parseInt(notification, 10)
      notificationMinutes = Number.isFinite(parsed) ? parsed : null
    }

    const normalizedStartDate = isAllDay
      ? set(new Date(startDate), {
          hours: 0,
          minutes: 0,
          seconds: 0,
          milliseconds: 0,
        })
      : startInstant()
    const normalizedEndDate = isAllDay
      ? set(addDays(new Date(endDate), 1), {
          hours: 0,
          minutes: 0,
          seconds: 0,
          milliseconds: 0,
        })
      : endInstant()

    const recurring = isRecurringEvent
    let rule: string | null = null
    if (recurrenceEnabled && (!recurring || applyTo !== 'single')) {
      const parts = buildRruleParts()
      if (parts) {
        try {
          rule = rruleFromParts(parts)
        } catch {
          rule = null
        }
      }
    }

    const eventData: CalendarEvent = {
      // A draft saves under the id its Meeting was already attached to — the
      // meeting exists before the event does now, so the id cannot be minted
      // here or the attachment would point at nothing.
      id: event?.id || draftEventId,
      title: title.trim() || t.untitledInParentheses,
      isAllDay,
      startDate: normalizedStartDate,
      endDate: normalizedEndDate,
      rrule: recurring
        ? applyTo !== 'single'
          ? (rule ?? event.rrule ?? null)
          : (event.rrule ?? null)
        : rule,
      seriesId: event?.seriesId ?? null,
      seriesStartDate: event?.seriesStartDate ?? null,
      recurrenceId: event?.recurrenceId ?? null,
      location,
      participants: participantEmails,
      notification: notificationMinutes,
      // No reminder time means nothing to email, whatever the checkbox says.
      emailReminder: notificationMinutes === null ? false : emailReminder,
      description,
      color,
      calendarId:
        selectedCalendar === '__uncategorized__' ? '' : selectedCalendar,
      // The room already exists, so the optimistic row carries it and the
      // preview shows the link with no gap before the server response lands.
      meeting: meetingDraft.meeting,
    }

    if (event && recurring) {
      const alreadyInvited = invitedEmailsOf(event)
      setSaveScope(applyTo)
      setParticipantScope(canAllScope ? 'all' : 'single')
      setPendingScopeSubmit({
        eventData,
        emails: participantEmails,
        newEmails: participantEmails.filter(
          (email) => !alreadyInvited.has(email.toLowerCase()),
        ),
      })
      setSaveScopeOpen(true)
      return
    }

    // A NEW recurring event with participants also needs the scope prompt: the
    // participants must land on one occurrence or the whole series.
    if (!event && recurring && participantEmails.length > 0) {
      setSaveScope('all')
      setParticipantScope('all')
      setPendingScopeSubmit({
        eventData,
        emails: participantEmails,
        newEmails: participantEmails,
      })
      setSaveScopeOpen(true)
      return
    }

    // Saving is what commits a room created against this draft. Said before the
    // write starts, because the save closes the editor and the close is what
    // runs the dismissal cleanup — the two would otherwise race, and the
    // cleanup could delete the meeting the save was about to keep.
    meetingDraft.keep()

    if (event) {
      const alreadyInvited = invitedEmailsOf(event)
      const newEmails = participantEmails.filter(
        (email) => !alreadyInvited.has(email.toLowerCase()),
      )
      onEventUpdate(eventData, recurring ? applyTo : undefined)
      onInvitesAdded(event.id, newEmails)
    } else {
      onEventAdd(eventData)
      onInvitesAdded(eventData.id, participantEmails)
    }
  }

  /** Emails already invited, from both the legacy list and the invite rows. */
  const invitedEmailsOf = (target: CalendarEvent): Set<string> =>
    new Set(
      [
        ...(target.participants ?? []),
        ...(target.invites ?? []).map((i) => i.email),
      ].map((email) => email.trim().toLowerCase()),
    )

  const confirmScopeSave = () => {
    if (!pendingScopeSubmit) return
    const { eventData, newEmails } = pendingScopeSubmit

    // Belt guard: never submit a scope that isn't offered. Applies to the
    // participant scope too, which has the same first-occurrence restriction.
    const scope = saveScope === 'all' && !canAllScope ? 'single' : saveScope
    const inviteScope =
      participantScope === 'all' && event && !canAllScope
        ? 'single'
        : participantScope

    meetingDraft.keep()

    if (event) {
      onEventUpdate(eventData, scope)
      onInvitesAdded(event.id, newEmails, inviteScope)
    } else {
      onEventAdd(eventData)
      onInvitesAdded(eventData.id, newEmails, inviteScope)
    }

    setSaveScopeOpen(false)
    setPendingScopeSubmit(null)
    onOpenChange(false)
  }

  const renderTimeSelector = (
    value: TimeInput,
    onChange: (hours: string, minutes: string) => void,
    onCustomInput: (input: string) => void,
    isOpen: boolean,
    setOpen: (open: boolean) => void,
    hasError: boolean,
  ) => {
    const displayTime = value.isCustomInput
      ? value.rawInput
      : `${value.hours}:${value.minutes}`

    return (
      <Popover open={isOpen} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            className={cn(
              PILL,
              'w-auto',
              hasError && 'text-red-500 ring-1 ring-red-500',
              !displayTime && 'text-muted-foreground',
            )}
          >
            <span className="truncate">{displayTime || t.selectTime}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <div className="p-3 space-y-3">
            <div className="flex items-center space-x-2">
              <Select
                value={value.hours}
                onValueChange={(newHour) => onChange(newHour, value.minutes)}
              >
                <SelectTrigger className="min-w-[70px]">
                  <SelectValue placeholder={t.hourAbbrev} />
                </SelectTrigger>
                <SelectContent>
                  {hourOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <span className="text-center">:</span>

              <Select
                value={value.minutes}
                onValueChange={(newMinute) => onChange(value.hours, newMinute)}
              >
                <SelectTrigger className="min-w-[70px]">
                  <SelectValue placeholder={t.minuteAbbrev} />
                </SelectTrigger>
                <SelectContent>
                  {minuteOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col space-y-1">
              <Label htmlFor="custom-time">{t.customTimeFormatLabel}</Label>
              <Input
                id="custom-time"
                value={value.isCustomInput ? value.rawInput : ''}
                onChange={(e) => onCustomInput(e.target.value)}
                placeholder="14:30"
                className={cn(hasError && 'border-red-500')}
              />
              {hasError && (
                <p className="text-xs text-red-500">
                  {t.customTimeFormatError}
                </p>
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    )
  }

  const editorAnchorNode = (
    <PopoverAnchor asChild>
      <div style={anchorStyle} />
    </PopoverAnchor>
  )

  const renderedEditorAnchor =
    effectiveAnchorRect && scrollContainerRef?.current
      ? createPortal(editorAnchorNode, scrollContainerRef.current)
      : editorAnchorNode

  return (
    <>
      <RemoveScroll enabled={open}>
        <Popover open={open} onOpenChange={onOpenChange} modal={false}>
          {renderedEditorAnchor}
          <PopoverContent
            side={popoverSide}
            align="center"
            sideOffset={12}
            collisionPadding={12}
            // Height caps at Radix's measured available height, not a vh
            // guess: on a tablet-landscape screen the browser chrome (address
            // bar, tab strip) eats into the viewport, so 85vh overflowed and
            // the submit buttons could never be scrolled into reach.
            // `--radix-popover-content-available-height` is what actually
            // fits between the anchor and the collision boundary.
            className={cn(
              // `mobile-fullscreen`: below 768px the editor becomes a
              // full-screen overlay (ADR-0019); the rule lives in globals.css.
              // There the desktop zoom entrance reads as a jump on a
              // full-screen surface, so the mobile variant slides up instead.
              'mobile-fullscreen flex w-[min(96vw,28rem)] max-h-[min(var(--radix-popover-content-available-height),40rem)] flex-col rounded-lg p-0 max-md:data-open:zoom-in-100 max-md:data-open:slide-in-from-bottom-8 max-md:data-closed:zoom-out-100 max-md:data-closed:slide-out-to-bottom-8 max-md:duration-200',
              replacesPreview && 'data-open:animate-none',
              'event-ai-glow relative',
            )}
            data-ai-active={isAiParsing ? '' : undefined}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onInteractOutside={(e) => {
              // Radix popups (selects, date pickers) render in portals outside
              // this content; closing the editor when one is clicked would
              // discard the form mid-edit.
              const target = e.target instanceof Element ? e.target : null
              if (target?.closest('[data-radix-popper-content-wrapper]')) {
                e.preventDefault()
              }
            }}
          >
            {isAiParsing && (
              <div aria-hidden="true" className="event-ai-splash" />
            )}
            <div className="flex shrink-0 items-center justify-between px-4 pt-3">
              <h2 className="select-none px-1 text-sm font-medium text-muted-foreground">
                {event ? t.update : t.createEvent}
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 rounded-full"
                aria-label={t.cancel}
                onClick={() => onOpenChange(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4">
              <div className="min-w-0 space-y-3">
                {/*
                The title field lives OUTSIDE the <form> below, and that is
                the fix for "Enter in the title jumps to the next input".

                A text input inside a form is owned by it, so Enter is the
                browser's implicit submission. This editor ends in a
                type="submit" button, so that Enter reaches form submission
                — and cancelling it from keydown is not dependable. An input
                with no form owner has no implicit submission at all: Enter
                can only mean "parse this text", and the caret stays put.

                The field is also React-controlled (value/onChange on state),
                so it behaves identically outside a form — the value is read
                from state at save time, never from FormData.

                It stays mounted for the whole parse (readOnly and still
                readable, status painted beside it) because swapping it for a skeleton
                would unmount the focused element, and moving it inside the
                disabled fieldset below would blur it — either one hands
                focus to the next control.
                */}
                <div className="flex items-center gap-2.5 border-b border-border/70 px-1 pb-1">
                  <Label htmlFor="title" className="sr-only">
                    {t.title}
                  </Label>
                  <span
                    aria-hidden
                    className="w-[3px] shrink-0 self-stretch"
                    style={{ backgroundColor: getEventAccentColor(color) }}
                  />
                  <div className="relative min-w-0 flex-1">
                    <Input
                      id="title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      onKeyDown={handleTitleKeyDown}
                      readOnly={isAiParsing}
                      aria-busy={isAiParsing}
                      placeholder={
                        AI_ENABLED && !event ? t.aiQuickCreateHint : t.title
                      }
                      className={cn(
                        'h-12 rounded-none border-0 bg-transparent px-0 text-2xl font-semibold tracking-tight placeholder:text-base placeholder:font-normal placeholder:tracking-normal focus-visible:ring-0 md:text-2xl dark:bg-transparent',
                        AI_ENABLED &&
                          !event &&
                          (title.trim() ? 'pr-44' : 'pr-10'),
                        isAiParsing && 'event-ai-title',
                      )}
                    />
                    {AI_ENABLED && !event && !isAiParsing && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!title.trim()}
                        title={`${t.aiQuickCreateHint}. ${t.aiQuickCreateEnter}`}
                        aria-label={`${t.aiQuickCreateHint}. ${t.aiQuickCreateEnter}`}
                        onClick={() => void runAiParse()}
                        data-ready={title.trim() ? '' : undefined}
                        className="event-ai-suggest absolute inset-y-0 right-1.5 my-auto h-7 max-w-[58%] gap-1.5 px-1.5 text-muted-foreground"
                      >
                        <AssistantIcon className="event-ai-suggest__icon size-3.5 shrink-0" />
                        <span className="event-ai-suggest__label truncate text-xs">
                          {t.aiQuickCreateEnter}
                        </span>
                        <span
                          aria-hidden="true"
                          className="event-ai-suggest__key shrink-0"
                        >
                          ↵
                        </span>
                      </Button>
                    )}
                    {isAiParsing && (
                      <div
                        role="status"
                        aria-live="polite"
                        aria-label={t.aiAssistantThinking}
                        className="event-ai-status pointer-events-none absolute top-1/2 right-1.5 flex h-7 -translate-y-1/2 items-center gap-1.5 rounded-lg px-1.5"
                      >
                        <AssistantIcon className="event-ai-status__icon size-3.5" />
                        <span className="event-ai-status__label text-[11px] font-medium">
                          {t.aiAssistantThinking}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/*
                Native fieldset disabling freezes the REST of the form
                mid-parse — not just the AI-fillable fields — so a
                half-applied draft can never be saved or edited under the
                veil.
              */}
                <form
                  onSubmit={handleSubmit}
                  aria-busy={isAiParsing}
                  className={cn('event-ai-veil', isAiParsing && 'is-active')}
                >
                  <fieldset
                    disabled={isAiParsing}
                    className="min-w-0 space-y-3"
                  >
                    <div className={GROUP}>
                      <div className={ROW}>
                        <Label htmlFor="all-day" className={ROW_LABEL}>
                          {t.allDay}
                        </Label>
                        <Checkbox
                          id="all-day"
                          className={CHECK}
                          checked={isAllDay}
                          onCheckedChange={(checked) => {
                            const isChecked = checked as boolean
                            setIsAllDay(isChecked)

                            if (isChecked) {
                              setStartTime({
                                hours: '00',
                                minutes: '00',
                                rawInput: '00:00',
                                isCustomInput: false,
                              })

                              setEndTime({
                                hours: '23',
                                minutes: '59',
                                rawInput: '23:59',
                                isCustomInput: false,
                              })
                            }
                          }}
                        />
                      </div>
                      <div className={ROW}>
                        <Label className={ROW_LABEL}>{t.startTime}</Label>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Popover
                            open={startDateOpen}
                            onOpenChange={setStartDateOpen}
                          >
                            <PopoverTrigger asChild>
                              <Button variant="ghost" className={PILL}>
                                {format(startDate, 'yyyy-MM-dd')}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent
                              className="w-auto p-0"
                              align="start"
                            >
                              <Calendar
                                mode="single"
                                selected={startDate}
                                onSelect={(date) => {
                                  if (date) {
                                    handleStartDateChange(date)
                                    setStartDateOpen(false)
                                  }
                                }}
                              />
                            </PopoverContent>
                          </Popover>
                          {!isAllDay &&
                            renderTimeSelector(
                              startTime,
                              handleStartTimeChange,
                              handleStartTimeInput,
                              startTimeOpen,
                              setStartTimeOpen,
                              startTimeError,
                            )}
                        </div>
                      </div>
                      <div className={ROW}>
                        <Label className={ROW_LABEL}>{t.endTime}</Label>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Popover
                            open={endDateOpen}
                            onOpenChange={setEndDateOpen}
                          >
                            <PopoverTrigger asChild>
                              <Button variant="ghost" className={PILL}>
                                {format(endDate, 'yyyy-MM-dd')}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent
                              className="w-auto p-0"
                              align="start"
                            >
                              <Calendar
                                mode="single"
                                selected={endDate}
                                onSelect={(date) => {
                                  if (date) {
                                    setEndDate(date)
                                    setEndDateOpen(false)

                                    const fullStartDate = getFullStartDate()
                                    const possibleEndDate = combineDateTime(
                                      date,
                                      endTime,
                                    )

                                    if (possibleEndDate < fullStartDate) {
                                      setEndTimeError(true)
                                    } else {
                                      setEndTimeError(false)
                                    }
                                  }
                                }}
                                disabled={(date) => date < startDate}
                              />
                            </PopoverContent>
                          </Popover>
                          {!isAllDay &&
                            renderTimeSelector(
                              endTime,
                              (hours, minutes) => {
                                setEndTime({
                                  hours,
                                  minutes,
                                  rawInput: `${hours}:${minutes}`,
                                  isCustomInput: false,
                                })

                                const fullStartDate = getFullStartDate()
                                const possibleEndDate = set(new Date(endDate), {
                                  hours: parseInt(hours, 10),
                                  minutes: parseInt(minutes, 10),
                                  seconds: 0,
                                })

                                setEndTimeError(possibleEndDate < fullStartDate)
                              },
                              handleEndTimeInput,
                              endTimeOpen,
                              setEndTimeOpen,
                              endTimeError,
                            )}
                        </div>
                      </div>
                      {endTimeError && !isAllDay && (
                        <p className="px-3 py-2 text-xs text-red-500">
                          {t.endTimeError}
                        </p>
                      )}
                    </div>

                    <div className={GROUP}>
                      <div className={ROW}>
                        <Label htmlFor="calendar" className={ROW_LABEL}>
                          {t.calendar}
                        </Label>
                        <Select
                          value={calendarSelectValue}
                          onValueChange={(value) => {
                            setSelectedCalendar(value)
                            if (value !== '__uncategorized__') {
                              setColor(getEventColorByCalendarId(value))
                            }
                          }}
                        >
                          <SelectTrigger id="calendar" className={ROW_SELECT}>
                            <SelectValue placeholder={t.selectCalendar} />
                          </SelectTrigger>
                          <SelectContent>
                            {calendars.length > 0 && (
                              <SelectItem value="__uncategorized__">
                                <div className="flex items-center">
                                  <div className="size-2.5 rounded-full mr-2 border border-muted-foreground/50" />
                                  {t.uncategorized}
                                </div>
                              </SelectItem>
                            )}
                            {calendars.map((calendar) => (
                              <SelectItem key={calendar.id} value={calendar.id}>
                                <div className="flex items-center">
                                  <div
                                    className="size-2.5 rounded-full mr-2"
                                    style={{
                                      backgroundColor: getCategoryAccentColor(
                                        calendar.color,
                                      ),
                                    }}
                                  />
                                  {calendar.name}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className={cn(ROW, 'flex-wrap')}>
                        <Label className={ROW_LABEL}>{t.color}</Label>
                        <RadioGroup
                          value={color}
                          onValueChange={setColor}
                          aria-label={t.color}
                          disabled={isAiParsing}
                          className="flex flex-wrap items-center gap-2.5 py-1"
                        >
                          {EVENT_COLOR_OPTIONS.map((option) => (
                            <RadioGroupItem
                              key={option.value}
                              value={option.value}
                              aria-label={t[option.labelKey]}
                              title={t[option.labelKey]}
                              className="size-5 border-0 text-white shadow-none ring-offset-2 ring-offset-background data-checked:text-white data-checked:ring-2 data-checked:ring-foreground/40"
                              style={{
                                backgroundColor:
                                  EVENT_BG_TO_ACCENT[option.value],
                              }}
                            />
                          ))}
                        </RadioGroup>
                      </div>
                    </div>

                    <div className={GROUP}>
                      <div className={ROW}>
                        <Label htmlFor="location" className={ROW_LABEL}>
                          {t.location}
                        </Label>
                        <Input
                          id="location"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          className={ROW_INPUT}
                        />
                      </div>

                      <EventMeetingField draft={meetingDraft} />

                      <div>
                        <div className={ROW}>
                          <Label htmlFor="participants" className={ROW_LABEL}>
                            {t.participants}
                          </Label>
                          <Input
                            id="participants"
                            value={participants}
                            onChange={(e) => {
                              setParticipants(e.target.value)
                              if (participantError) setParticipantError('')
                            }}
                            placeholder={t.participantsPlaceholder}
                            className={ROW_INPUT}
                          />
                        </div>
                        {participantError && (
                          <p className="px-3 pb-2 text-xs text-destructive">
                            {participantError}
                          </p>
                        )}
                      </div>
                    </div>

                    <section
                      aria-label={t.repeatRule}
                      className={cn(GROUP, 'empty:hidden')}
                    >
                      {(!event || !isRecurringEvent) && (
                        <div className={ROW}>
                          <Label htmlFor="repeat" className={ROW_LABEL}>
                            {t.repeatLabel}
                          </Label>
                          <Checkbox
                            id="repeat"
                            className={CHECK}
                            checked={recurrenceEnabled}
                            onCheckedChange={(checked) => {
                              const enabled = checked as boolean
                              setRecurrenceEnabled(enabled)
                              if (enabled) {
                                setRecWeeklyDays([weekdayOfDate(startDate)])
                              }
                            }}
                          />
                        </div>
                      )}

                      {event && isRecurringEvent && (
                        <div className={ROW}>
                          <Label htmlFor="edit-scope" className={ROW_LABEL}>
                            {t.repeatScope}
                          </Label>
                          <Select
                            value={applyTo}
                            onValueChange={(value) =>
                              setApplyTo(
                                value as 'single' | 'following' | 'all',
                              )
                            }
                          >
                            <SelectTrigger
                              id="edit-scope"
                              className={ROW_SELECT}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="single">
                                {t.repeatScopeSingle}
                              </SelectItem>
                              <SelectItem
                                value={canAllScope ? 'all' : 'following'}
                              >
                                {canAllScope
                                  ? t.repeatScopeAll
                                  : t.repeatScopeFollowing}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      {recurrenceEnabled &&
                        (event === null || applyTo !== 'single') && (
                          <div className="divide-y divide-border/70">
                            <div className={ROW}>
                              <Label
                                htmlFor="repeat-frequency"
                                className={ROW_LABEL}
                              >
                                {t.repeatLabel}
                              </Label>
                              <Select
                                value={recFreq}
                                onValueChange={(value) =>
                                  setRecFreq(
                                    value as
                                      | 'DAILY'
                                      | 'WEEKLY'
                                      | 'MONTHLY'
                                      | 'YEARLY',
                                  )
                                }
                              >
                                <SelectTrigger
                                  id="repeat-frequency"
                                  className={ROW_SELECT}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="DAILY">
                                    {t.repeatFrequencyDaily}
                                  </SelectItem>
                                  <SelectItem value="WEEKLY">
                                    {t.repeatFrequencyWeekly}
                                  </SelectItem>
                                  <SelectItem value="MONTHLY">
                                    {t.repeatFrequencyMonthly}
                                  </SelectItem>
                                  <SelectItem value="YEARLY">
                                    {t.repeatFrequencyYearly}
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className={ROW}>
                              <Label
                                htmlFor="repeat-interval"
                                className="min-w-0 font-normal"
                              >
                                {t.repeatEveryIntervalHint}
                              </Label>
                              <Input
                                id="repeat-interval"
                                type="number"
                                min={1}
                                value={recInterval}
                                onChange={(e) =>
                                  setRecInterval(
                                    Math.max(
                                      1,
                                      parseInt(e.target.value, 10) || 1,
                                    ),
                                  )
                                }
                                className={cn(PILL, 'w-16 text-center')}
                              />
                            </div>

                            {recFreq === 'WEEKLY' && (
                              <div className="grid grid-cols-7 gap-1 px-2 py-2">
                                {WEEKDAY_ORDER.map((d) => {
                                  const selected = recWeeklyDays.includes(d)
                                  return (
                                    <Button
                                      key={d}
                                      type="button"
                                      size="sm"
                                      className="h-8 min-w-0 rounded-full px-0 text-xs"
                                      variant={selected ? 'default' : 'ghost'}
                                      aria-pressed={selected}
                                      onClick={() =>
                                        setRecWeeklyDays((prev) =>
                                          selected
                                            ? prev.filter((x) => x !== d)
                                            : [...prev, d],
                                        )
                                      }
                                    >
                                      <span className="truncate">
                                        {weekdayLabel(d)}
                                      </span>
                                    </Button>
                                  )
                                })}
                              </div>
                            )}

                            {recFreq === 'MONTHLY' && (
                              <div className="flex flex-col items-center gap-2 px-3 py-2">
                                <div className="grid w-full grid-cols-2 gap-0.5 rounded-lg bg-muted p-0.5">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className={SEGMENT}
                                    onClick={() => setRecMonthlyMode('day')}
                                    aria-pressed={recMonthlyMode === 'day'}
                                  >
                                    {t.repeatMonthlyModeDay}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className={SEGMENT}
                                    onClick={() => setRecMonthlyMode('weekday')}
                                    aria-pressed={recMonthlyMode === 'weekday'}
                                  >
                                    {t.repeatMonthlyModeWeekday}
                                  </Button>
                                </div>
                                {recMonthlyMode === 'day' ? (
                                  <Input
                                    type="number"
                                    min={1}
                                    max={31}
                                    value={recMonthlyDay}
                                    onChange={(e) =>
                                      setRecMonthlyDay(
                                        Math.min(
                                          31,
                                          Math.max(
                                            1,
                                            parseInt(e.target.value, 10) || 1,
                                          ),
                                        ),
                                      )
                                    }
                                    className={cn(PILL, 'w-20 text-center')}
                                  />
                                ) : (
                                  <div className="flex gap-2">
                                    <Select
                                      value={String(recMonthlyWeek)}
                                      onValueChange={(v) =>
                                        setRecMonthlyWeek(parseInt(v, 10))
                                      }
                                    >
                                      <SelectTrigger
                                        className={cn(PILL, 'w-[110px]')}
                                      >
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {[1, 2, 3, 4, -1].map((w) => (
                                          <SelectItem key={w} value={String(w)}>
                                            {w === -1
                                              ? t.recurrenceLastWeek
                                              : t.recurrenceNthWeek.replace(
                                                  '{n}',
                                                  String(w),
                                                )}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                    <Select
                                      value={recMonthlyWeekday}
                                      onValueChange={setRecMonthlyWeekday}
                                    >
                                      <SelectTrigger
                                        className={cn(PILL, 'w-[110px]')}
                                      >
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {WEEKDAY_ORDER.map((d) => (
                                          <SelectItem key={d} value={d}>
                                            {weekdayLabel(d)}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                )}
                              </div>
                            )}

                            {recFreq === 'YEARLY' && (
                              <div className="flex justify-center gap-2 px-3 py-2">
                                <Select
                                  value={String(recYearlyMonth)}
                                  onValueChange={(v) =>
                                    setRecYearlyMonth(parseInt(v, 10))
                                  }
                                >
                                  <SelectTrigger
                                    className={cn(PILL, 'w-[130px]')}
                                  >
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {Array.from(
                                      { length: 12 },
                                      (_, i) => i + 1,
                                    ).map((m) => (
                                      <SelectItem key={m} value={String(m)}>
                                        {t.recurrenceYearlyMonth.replace(
                                          '{n}',
                                          String(m),
                                        )}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <Input
                                  type="number"
                                  min={1}
                                  max={31}
                                  value={recYearlyDay}
                                  onChange={(e) =>
                                    setRecYearlyDay(
                                      Math.min(
                                        31,
                                        Math.max(
                                          1,
                                          parseInt(e.target.value, 10) || 1,
                                        ),
                                      ),
                                    )
                                  }
                                  className={cn(PILL, 'w-20 text-center')}
                                />
                              </div>
                            )}

                            <div className={cn(ROW, 'flex-wrap')}>
                              <Label htmlFor="repeat-end" className={ROW_LABEL}>
                                {t.repeatEnds}
                              </Label>
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <Select
                                  value={recEndMode}
                                  onValueChange={(value) =>
                                    setRecEndMode(
                                      value as 'never' | 'count' | 'until',
                                    )
                                  }
                                >
                                  <SelectTrigger
                                    id="repeat-end"
                                    className={ROW_SELECT}
                                  >
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {(
                                      [
                                        ['never', t.repeatEndNever],
                                        ['count', t.repeatEndCount],
                                        ['until', t.repeatEndUntil],
                                      ] as const
                                    ).map(([value, label]) => (
                                      <SelectItem key={value} value={value}>
                                        {label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                {recEndMode === 'count' && (
                                  <div className="flex items-center gap-2">
                                    <Input
                                      type="number"
                                      aria-label={t.repeatOccurrencesSuffix}
                                      min={1}
                                      value={recCount}
                                      onChange={(e) =>
                                        setRecCount(
                                          Math.max(
                                            1,
                                            parseInt(e.target.value, 10) || 1,
                                          ),
                                        )
                                      }
                                      className={cn(PILL, 'w-16 text-center')}
                                    />
                                    <span className="text-sm text-muted-foreground">
                                      {t.repeatOccurrencesSuffix}
                                    </span>
                                  </div>
                                )}
                                {recEndMode === 'until' && (
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        className={PILL}
                                      >
                                        {recUntil.toLocaleDateString(
                                          languageCode,
                                          {
                                            year: 'numeric',
                                            month: 'short',
                                            day: 'numeric',
                                          },
                                        )}
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent
                                      className="w-auto p-0"
                                      align="start"
                                    >
                                      <Calendar
                                        mode="single"
                                        selected={recUntil}
                                        onSelect={(date) => {
                                          if (date) setRecUntil(date)
                                        }}
                                      />
                                    </PopoverContent>
                                  </Popover>
                                )}
                              </div>
                            </div>

                            {rulePreview && (
                              <p className="px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                                {rulePreview}
                              </p>
                            )}
                          </div>
                        )}

                      {seriesRule &&
                        isRecurringEvent &&
                        event &&
                        applyTo === 'single' && (
                          <p className="px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                            {describeRecurrence(seriesRule, languageCode)}
                          </p>
                        )}
                    </section>

                    <div className={GROUP}>
                      <div className={ROW}>
                        <Label htmlFor="notification" className={ROW_LABEL}>
                          {t.notification}
                        </Label>
                        <Select
                          value={notification}
                          onValueChange={handleNotificationChange}
                        >
                          <SelectTrigger
                            id="notification"
                            className={ROW_SELECT}
                          >
                            <SelectValue placeholder={t.selectNotification} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NO_REMINDER}>
                              {t.noReminder}
                            </SelectItem>
                            <SelectItem value="0">{t.atEventTime}</SelectItem>
                            <SelectItem value="5">
                              {t.minutesBefore.replace('{minutes}', '5')}
                            </SelectItem>
                            <SelectItem value="15">
                              {t.minutesBefore.replace('{minutes}', '15')}
                            </SelectItem>
                            <SelectItem value="30">
                              {t.minutesBefore.replace('{minutes}', '30')}
                            </SelectItem>
                            <SelectItem value="60">
                              {t.hourBefore.replace('{hours}', '1')}
                            </SelectItem>
                            <SelectItem value="custom">
                              {t.customTime}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {notification === 'custom' && (
                        <div className={ROW}>
                          <Label
                            htmlFor="custom-notification-time"
                            className="min-w-0 font-normal"
                          >
                            {t.customTimeMinutes}
                          </Label>
                          <Input
                            id="custom-notification-time"
                            type="number"
                            min="1"
                            value={customNotificationTime}
                            onChange={(e) =>
                              setCustomNotificationTime(e.target.value)
                            }
                            required
                            className={cn(PILL, 'w-20 text-center')}
                          />
                        </div>
                      )}

                      {/*
              Disabled with no reminder selected: an email reminder needs a
              reminder time to be sent at. See ADR-0010.
            */}
                      <div className={ROW}>
                        <Label
                          htmlFor="email-reminder"
                          className={cn(
                            'font-normal',
                            notification === NO_REMINDER &&
                              'text-muted-foreground',
                          )}
                        >
                          {t.emailReminder}
                        </Label>
                        <Checkbox
                          id="email-reminder"
                          className={CHECK}
                          checked={emailReminder}
                          disabled={notification === NO_REMINDER}
                          onCheckedChange={(checked) =>
                            setEmailReminder(checked as boolean)
                          }
                        />
                      </div>
                    </div>

                    <div className={GROUP}>
                      <Label htmlFor="description" className="sr-only">
                        {t.description}
                      </Label>
                      <Textarea
                        id="description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder={t.description}
                        className="min-h-20 rounded-xl border-0 bg-transparent px-3 py-2.5 focus-visible:ring-2 dark:bg-transparent"
                      />
                    </div>

                    <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap justify-end gap-2 border-t border-border/70 bg-popover px-4 py-3">
                      {event && (
                        <Button
                          type="button"
                          variant="destructive"
                          className="mr-auto"
                          disabled={readOnly}
                          onClick={() => {
                            onEventDelete(
                              event.id,
                              isRecurringEvent ? applyTo : undefined,
                            )
                            onOpenChange(false)
                          }}
                        >
                          {t.delete}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => onOpenChange(false)}
                      >
                        {t.cancel}
                      </Button>
                      <Button
                        type="submit"
                        className="min-w-20"
                        disabled={readOnly}
                      >
                        {event ? t.update : t.save}
                      </Button>
                    </div>
                  </fieldset>
                </form>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </RemoveScroll>

      <AlertDialog open={saveScopeOpen} onOpenChange={setSaveScopeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.repeatScope}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.updateEventScopeDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <RadioGroup
            value={saveScope}
            onValueChange={(value) =>
              setSaveScope(value as 'single' | 'following' | 'all')
            }
          >
            {applyTo === 'single' && (
              <div className="flex items-center gap-2">
                <RadioGroupItem value="single" id="save-scope-single" />
                <Label htmlFor="save-scope-single">{t.repeatScopeSingle}</Label>
              </div>
            )}
            {!canAllScope && (
              <div className="flex items-center gap-2">
                <RadioGroupItem value="following" id="save-scope-following" />
                <Label htmlFor="save-scope-following">
                  {t.repeatScopeFollowing}
                </Label>
              </div>
            )}
            {canAllScope && (
              <div className="flex items-center gap-2">
                <RadioGroupItem value="all" id="save-scope-all" />
                <Label htmlFor="save-scope-all">{t.repeatScopeAll}</Label>
              </div>
            )}
          </RadioGroup>

          {/*
            Only shown when participants actually changed — a third chained
            confirmation dialog would be punishing, so this lives here instead.
          */}
          {(pendingScopeSubmit?.newEmails.length ?? 0) > 0 && (
            <div className="space-y-2 border-t pt-4">
              <Label>{t.participantScope}</Label>
              <p className="text-xs text-muted-foreground">
                {t.participantScopeDescription}
              </p>
              <RadioGroup
                value={participantScope}
                onValueChange={(value) =>
                  setParticipantScope(value as 'single' | 'following' | 'all')
                }
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="single" id="invite-scope-single" />
                  <Label htmlFor="invite-scope-single">
                    {t.repeatScopeSingle}
                  </Label>
                </div>
                {event && !canAllScope && (
                  <div className="flex items-center gap-2">
                    <RadioGroupItem
                      value="following"
                      id="invite-scope-following"
                    />
                    <Label htmlFor="invite-scope-following">
                      {t.repeatScopeFollowing}
                    </Label>
                  </div>
                )}
                {(!event || canAllScope) && (
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="all" id="invite-scope-all" />
                    <Label htmlFor="invite-scope-all">{t.repeatScopeAll}</Label>
                  </div>
                )}
              </RadioGroup>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingScopeSubmit(null)}>
              {t.cancel}
            </AlertDialogCancel>
            <AlertDialogAction onClick={confirmScopeSave}>
              {t.update}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
