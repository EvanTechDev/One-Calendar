import type { Language } from '@zntr/i18n/calendar'

/**
 * The date and time lines of an event, in the reader's locale. `start` and
 * `end` are wall-clock dates, already converted to the calendar's timezone.
 * `time` is null when `date` says it all.
 */
export function formatEventWhen({
  start,
  end,
  isAllDay,
  language,
  timeFormat,
}: {
  start: Date
  end: Date
  isAllDay: boolean
  language: Language
  timeFormat: '24h' | '12h'
}): { date: string; time: string | null } {
  // An end of exactly midnight belongs to the day before for all-day events.
  const lastDay =
    isAllDay && end > start && end.getHours() + end.getMinutes() === 0
      ? new Date(end.getTime() - 1)
      : end
  const sameDay = start.toDateString() === lastDay.toDateString()
  const thisYear = start.getFullYear() === new Date().getFullYear()
  const day: Intl.DateTimeFormatOptions = {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    year: thisYear && sameDay ? undefined : 'numeric',
  }
  const clock: Intl.DateTimeFormatOptions = {
    hour: timeFormat === '12h' ? 'numeric' : '2-digit',
    minute: '2-digit',
    hourCycle: timeFormat === '12h' ? 'h12' : 'h23',
  }
  const range = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language, options).formatRange(start, lastDay)

  if (isAllDay) return { date: range(day), time: null }
  if (sameDay) {
    return {
      date: new Intl.DateTimeFormat(language, day).format(start),
      time: range(clock),
    }
  }
  return { date: range({ ...day, ...clock }), time: null }
}
