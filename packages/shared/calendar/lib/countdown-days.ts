export type CountdownRepeat = 'none' | 'weekly' | 'monthly' | 'yearly'

export const parseDateString = (dateStr: string) => {
  const [year, month, day] = dateStr.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export const TEXT_COLOR_MAP: Record<string, string> = {
  'bg-red-500': '#ef4444',
  'bg-blue-500': '#3b82f6',
  'bg-green-500': '#22c55e',
  'bg-yellow-500': '#eab308',
  'bg-purple-500': '#a855f7',
  'bg-pink-500': '#ec4899',
  'bg-indigo-500': '#6366f1',
  'bg-orange-500': '#f97316',
}

export const calculateDaysLeft = (
  dateStr: string,
  repeat: CountdownRepeat,
) => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const targetDate = parseDateString(dateStr)

  const daysInMonth = (year: number, monthIndex: number) =>
    new Date(year, monthIndex + 1, 0).getDate()

  const buildClampedDate = (
    year: number,
    monthIndex: number,
    day: number,
  ) => {
    const clampedDay = Math.min(day, daysInMonth(year, monthIndex))
    return new Date(year, monthIndex, clampedDay)
  }

  let nextDate = new Date(targetDate)

  if (repeat === 'weekly') {
    const targetDay = targetDate.getDay()
    const todayDay = today.getDay()
    const daysToAdd = (targetDay - todayDay + 7) % 7
    nextDate = new Date(today)
    nextDate.setDate(today.getDate() + daysToAdd)
  } else if (repeat === 'monthly') {
    nextDate = buildClampedDate(
      today.getFullYear(),
      today.getMonth(),
      targetDate.getDate(),
    )
    if (nextDate < today) {
      const nextMonth = today.getMonth() + 1
      const year = today.getFullYear() + Math.floor(nextMonth / 12)
      const month = nextMonth % 12
      nextDate = buildClampedDate(year, month, targetDate.getDate())
    }
  } else if (repeat === 'yearly') {
    nextDate = buildClampedDate(
      today.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
    )
    if (nextDate < today) {
      nextDate = buildClampedDate(
        today.getFullYear() + 1,
        targetDate.getMonth(),
        targetDate.getDate(),
      )
    }
  }

  if (repeat === 'none') {
    const diffTime = targetDate.getTime() - today.getTime()
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24))
  }

  const diffTime = nextDate.getTime() - today.getTime()
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24))
}
