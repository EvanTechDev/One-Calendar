'use client'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@zntr/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zntr/ui/select'
import { useCalendar } from '#calendar/components/providers/calendar-context'
import { useData } from '#calendar/components/providers/data-provider'
import { translations, type Language } from '@zntr/i18n/calendar'
import { Calendar } from '@zntr/ui/date-picker'
import { Checkbox } from '@zntr/ui/checkbox'
import { Button } from '@zntr/ui/button'
import { Spinner } from '@zntr/ui/spinner'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@zntr/ui/tooltip'
import { Input } from '@zntr/ui/input'
import { Label } from '@zntr/ui/label'
import {
  ArrowDown,
  ArrowUp,
  Edit2,
  MoreHorizontal,
  Plus,
  Trash2,
} from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { useCalendarHost } from '@zntr/shared/calendar/host'
import { useCalendarConnection } from '../connection-boundary'
import { cn } from '@zntr/utils'
import { toast } from 'sonner'
import { ZentraLogo } from '#calendar/components/brand/zentra-logo'
import { createCalendarApi } from '#calendar/lib/api-client'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@zntr/ui/dropdown-menu'

import type { CalendarEvent, ViewType } from '#calendar/lib/calendar-types'
import { SidebarHighlights } from './sidebar-highlights'
import { SidebarSection } from './sidebar-section'
import {
  getCategoryAccentColor,
  PALETTE_COLOR_OPTIONS,
} from '#calendar/lib/event-colors'

interface SidebarProps {
  onCreateEvent: () => void
  onDateSelect: (date: Date) => void
  onViewChange?: (view: ViewType) => void
  language?: Language
  selectedDate?: Date
  isCollapsed?: boolean
  onToggleCollapse?: () => void
  selectedCategoryFilters?: string[]
  onCategoryFilterChange?: (categoryId: string, checked: boolean) => void
  onCollapseTransitionEnd?: () => void
  embedded?: boolean
  onEventClick?: (event: CalendarEvent) => void
  /** Extra sections below the calendar list. */
  highlights?: ReactNode
}

export interface CalendarCategory {
  id: string
  name: string
  color: string
  keywords?: string[]
}

/**
 * The category colour menu. Derived from the shared palette so the swatch a
 * user picks and the hex its dot is painted with cannot disagree.
 */
const CALENDAR_COLOR_OPTIONS = PALETTE_COLOR_OPTIONS

/**
 * The sidebar's contents without the desktop column shell. The desktop
 * `Sidebar` and the mobile drawer both render this, so the two surfaces can
 * never drift apart. All state lives here; the desktop wrapper only owns the
 * collapse transition.
 */
export function SidebarBody({
  onCreateEvent,
  onDateSelect,
  onViewChange: _onViewChange,
  language = 'zh-CN',
  selectedDate,
  selectedCategoryFilters = [],
  onCategoryFilterChange,
  embedded = false,
  highlights,
}: Omit<
  SidebarProps,
  'isCollapsed' | 'onToggleCollapse' | 'onCollapseTransitionEnd'
>) {
  const { request } = useCalendarHost()
  const { readOnly } = useCalendarConnection()
  const api = useMemo(() => createCalendarApi(request), [request])
  const {
    calendars,
    events,
    setEvents,
    addCategory: addCategoryToStore,
    removeCategory: removeCategoryFromStore,
    updateCategory: updateCategoryInStore,
    moveCategory: moveCategoryInContext,
  } = useCalendar()

  const { createCategory, deleteCategory, deleteEvent } = useData()

  const [newCategoryName, setNewCategoryName] = useState('')
  const [newCategoryColor, setNewCategoryColor] = useState('bg-blue-500')
  const [showAddCategory, setShowAddCategory] = useState(false)
  const [creatingCategory, setCreatingCategory] = useState(false)
  const categoryCreationPending = useRef(false)
  const [localSelectedDate, setLocalSelectedDate] = useState<Date | undefined>(
    selectedDate || new Date(),
  )
  const [manageCategoriesOpen, setManageCategoriesOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [categoryToDelete, setCategoryToDelete] = useState<string | null>(null)
  const [deleteCategoryEvents, setDeleteCategoryEvents] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  )
  const [editingCategoryName, setEditingCategoryName] = useState('')
  const [editingCategoryColor, setEditingCategoryColor] =
    useState('bg-blue-500')
  const t = translations[language || 'zh-CN']
  const weekdayNames = t.sidebarCalendarWeekdaysShort
  const monthNames = t.sidebarCalendarMonthsLong
  const monthYearTemplate = t.sidebarCalendarMonthYearFormat

  const formatCalendarCaption = (date: Date) => {
    const month = monthNames[date.getMonth()]
    const year = new Intl.NumberFormat(language, { useGrouping: false }).format(
      date.getFullYear(),
    )
    return monthYearTemplate
      .replace('{{month}}', month)
      .replace('{{year}}', year)
  }

  const deleteText = {
    title: t.deleteConfirmationTitle,
    description: t.deleteConfirmationDescription,
    cancel: t.cancel,
    delete: t.delete,
    toastSuccess: t.categoryDeleted,
    toastDescription: t.categoryDeletedDescription,
  }
  // No `|| '…'` fallbacks: `translations` already spreads `en` beneath every
  // locale, so a key missing from a translation resolves to English rather than
  // undefined. The old Chinese fallbacks were unreachable, and being unreachable
  // they were never translated either.
  const deleteCategoryEventsLabel = t.deleteCategoryEvents
  const moveUpText = t.moveUp
  const moveDownText = t.moveDown

  useEffect(() => {
    if (selectedDate) {
      setLocalSelectedDate((prev) => {
        if (!prev || prev.getTime() !== selectedDate.getTime()) {
          return selectedDate
        }
        return prev
      })
    }
  }, [selectedDate])

  const addCategory = async () => {
    if (readOnly || categoryCreationPending.current) return
    if (newCategoryName.trim()) {
      categoryCreationPending.current = true
      setCreatingCategory(true)
      const name = newCategoryName.trim()
      const color = newCategoryColor
      try {
        const res = await createCategory({ name, color })
        addCategoryToStore({
          id: res.id,
          name: res.name,
          color: res.color,
        })
        setNewCategoryName('')
        setNewCategoryColor('bg-blue-500')
        setShowAddCategory(false)
        setManageCategoriesOpen(false)
        toast(t.categoryAdded, {
          description: `${t.categoryAddedDesc} "${name}" ${t.category}`,
        })
      } catch {
        toast.error(t.createCategoryFailed)
      } finally {
        categoryCreationPending.current = false
        setCreatingCategory(false)
      }
    }
  }

  const handleDeleteClick = (id: string) => {
    setCategoryToDelete(id)
    setDeleteCategoryEvents(false)
    setDeleteDialogOpen(true)
  }

  const handleEditClick = (id: string) => {
    const category = calendars.find((calendar) => calendar.id === id)
    if (!category) return
    setEditingCategoryId(id)
    setEditingCategoryName(category.name)
    setEditingCategoryColor(category.color)
    setEditDialogOpen(true)
  }

  const saveCategoryEdit = async () => {
    if (!editingCategoryId || !editingCategoryName.trim()) return
    const id = editingCategoryId
    const name = editingCategoryName.trim()
    const color = editingCategoryColor
    try {
      await createCategory({ id, name, color })
      updateCategoryInStore(id, { name, color })
      setEditDialogOpen(false)
      setEditingCategoryId(null)
      toast(t.categoryUpdated)
    } catch {
      toast.error(t.updateCategoryFailed)
    }
  }

  const handleMoveCategory = (id: string, direction: 'up' | 'down') => {
    if (readOnly) return
    const currentIndex = calendars.findIndex((cal) => cal.id === id)
    if (currentIndex === -1) return
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1
    if (targetIndex < 0 || targetIndex >= calendars.length) return

    const nextCalendars = [...calendars]
    const [moved] = nextCalendars.splice(currentIndex, 1)
    nextCalendars.splice(targetIndex, 0, moved)

    moveCategoryInContext(id, direction)

    nextCalendars.forEach((cal, i) => {
      api.categories
        .create({
          id: cal.id,
          name: cal.name,
          color: cal.color,
          sortOrder: i,
        })
        .catch(() => {})
    })

    toast(direction === 'up' ? moveUpText : moveDownText, {
      description: direction === 'up' ? t.categoryMovedUp : t.categoryMovedDown,
    })
  }

  const confirmDelete = async () => {
    if (readOnly) return
    if (categoryToDelete) {
      const id = categoryToDelete
      const shouldDeleteEvents = deleteCategoryEvents
      try {
        if (shouldDeleteEvents) {
          const eventsToDelete = events.filter(
            (event) => event.calendarId === id,
          )
          setEvents(events.filter((event) => event.calendarId !== id))
          await Promise.all(
            eventsToDelete.map((e) => deleteEvent(e.id).catch(() => {})),
          )
        } else {
          setEvents(events.filter((event) => event.calendarId !== id))
        }
        await deleteCategory(id)
        removeCategoryFromStore(id)
        setDeleteDialogOpen(false)
        setCategoryToDelete(null)
        setDeleteCategoryEvents(false)
        toast(deleteText.toastSuccess, {
          description: shouldDeleteEvents
            ? t.categoryDeletedWithEvents
            : deleteText.toastDescription,
        })
      } catch {
        toast.error('Failed to delete category')
      }
    }
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="px-2 pb-4">
        <div className="mb-3 flex items-center px-2 pt-4">
          {/* Decorative: the heading beside it already names the brand. */}
          <ZentraLogo decorative className="mr-2 size-7 shrink-0" />
          {embedded ? (
            <h2 className="select-none text-lg font-semibold">
              Zentra Calendar
            </h2>
          ) : (
            <h1 className="select-none text-lg font-semibold">
              Zentra Calendar
            </h1>
          )}
        </div>

        <div className="px-1">
          <Button
            className="h-9 w-full justify-center rounded-lg shadow-xs"
            onClick={onCreateEvent}
            variant="outline"
          >
            {t.createEvent}
          </Button>
        </div>

        <Calendar
          mode="single"
          selected={localSelectedDate}
          formatters={{
            formatCaption: (date) => formatCalendarCaption(date),
            formatWeekdayName: (date) => weekdayNames[date.getDay()],
          }}
          onSelect={(date) => {
            setLocalSelectedDate(date)
            if (date) onDateSelect(date)
          }}
          className="calendar-display mx-auto mt-4 w-full max-w-[196px] bg-transparent p-0 text-xs [--cell-size:--spacing(6)] [&_[data-day]]:text-xs [&_tr]:mt-0.5"
          classNames={{ root: 'w-full' }}
          captionLayout="dropdown"
        />

        <SidebarSection
          id="calendars"
          className="mt-4"
          title={t.myCalendars}
          actions={
            <button
              type="button"
              className="rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              aria-label={t.addNewCalendar}
              onClick={() => setManageCategoriesOpen(true)}
            >
              <Plus className="size-3.5" />
            </button>
          }
        >
          {calendars.map((calendar) => (
            <div
              key={calendar.id}
              className="group/row flex h-8 items-center justify-between rounded-md pr-1 pl-2 transition-colors hover:bg-accent"
            >
              <label className="flex min-w-0 flex-1 items-center gap-2">
                <Checkbox
                  checked={selectedCategoryFilters.includes(calendar.id)}
                  onCheckedChange={(checked) =>
                    onCategoryFilterChange?.(calendar.id, checked === true)
                  }
                  className="size-3.5 rounded-[4px] border-0 data-checked:text-white"
                  style={{
                    backgroundColor: getCategoryAccentColor(calendar.color),
                  }}
                />
                <span className="truncate text-[13px]">{calendar.name}</span>
              </label>
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 shrink-0 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100"
                        aria-label={`${t.more}: ${calendar.name}`}
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>
                    {t.more}: {calendar.name}
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => handleEditClick(calendar.id)}
                  >
                    <Edit2 className="mr-2 h-4 w-4" />
                    {t.edit}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handleDeleteClick(calendar.id)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    {t.delete}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handleMoveCategory(calendar.id, 'up')}
                    disabled={
                      calendars.findIndex(
                        (item) => item.id === calendar.id,
                      ) === 0
                    }
                  >
                    <ArrowUp className="mr-2 h-4 w-4" />
                    {moveUpText}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handleMoveCategory(calendar.id, 'down')}
                    disabled={
                      calendars.findIndex(
                        (item) => item.id === calendar.id,
                      ) ===
                      calendars.length - 1
                    }
                  >
                    <ArrowDown className="mr-2 h-4 w-4" />
                    {moveDownText}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
          {calendars.length > 0 && (
            <label className="flex h-8 items-center gap-2 rounded-md px-2 transition-colors hover:bg-accent">
              <Checkbox
                checked={selectedCategoryFilters.includes('__uncategorized__')}
                onCheckedChange={(checked) =>
                  onCategoryFilterChange?.(
                    '__uncategorized__',
                    checked === true,
                  )
                }
                className="size-3.5 rounded-[4px] border border-muted-foreground/60"
              />
              <span className="text-[13px] text-muted-foreground">
                {t.uncategorized}
              </span>
            </label>
          )}
          {showAddCategory && (
            <div className="flex items-center space-x-2">
              <Input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder={t.categoryName}
                className="text-sm"
              />
              <Button
                size="sm"
                onClick={addCategory}
                disabled={creatingCategory || !newCategoryName.trim()}
                aria-busy={creatingCategory}
              >
                {creatingCategory && <Spinner className="size-4" />}
                {t.addCategory}
              </Button>
            </div>
          )}
        </SidebarSection>

        {highlights}
      </div>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{deleteText.title}</DialogTitle>
            <DialogDescription>
              {deleteText.description}
              <div className="mt-3 flex items-center space-x-2">
                <Checkbox
                  id="delete-category-events"
                  checked={deleteCategoryEvents}
                  onCheckedChange={(checked) =>
                    setDeleteCategoryEvents(checked === true)
                  }
                />
                <Label htmlFor="delete-category-events">
                  {deleteCategoryEventsLabel}
                </Label>
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
            >
              {deleteText.cancel}
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              {deleteText.delete}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={manageCategoriesOpen}
        onOpenChange={(open) => {
          if (!categoryCreationPending.current) setManageCategoriesOpen(open)
        }}
      >
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t.createCategories}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="category-name">{t.categoryName}</Label>
              <Input
                id="category-name"
                disabled={creatingCategory}
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder={t.categoryName}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category-color">{t.color}</Label>
              <Select
                value={newCategoryColor}
                disabled={creatingCategory}
                onValueChange={setNewCategoryColor}
              >
                <SelectTrigger id="category-color">
                  <SelectValue placeholder={t.selectColor} />
                </SelectTrigger>
                <SelectContent>
                  {CALENDAR_COLOR_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <div className="flex items-center">
                        <div
                          className="w-4 h-4 rounded-full mr-2"
                          style={{
                            backgroundColor: getCategoryAccentColor(
                              option.value,
                            ),
                          }}
                        />
                        {t[option.labelKey]}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="justify-end">
            <Button
              variant="outline"
              onClick={() => setManageCategoriesOpen(false)}
              disabled={creatingCategory}
            >
              {t.cancel}
            </Button>
            <Button
              onClick={addCategory}
              disabled={creatingCategory || !newCategoryName.trim()}
              aria-busy={creatingCategory}
            >
              {creatingCategory ? (
                <Spinner className="mr-2 size-4" />
              ) : (
                <Plus className="mr-2 h-4 w-4" />
              )}
              {t.addCategory}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t.editCategory}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-category-name">{t.categoryName}</Label>
              <Input
                id="edit-category-name"
                value={editingCategoryName}
                onChange={(e) => setEditingCategoryName(e.target.value)}
                placeholder={t.categoryName}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-category-color">{t.color}</Label>
              <Select
                value={editingCategoryColor}
                onValueChange={setEditingCategoryColor}
              >
                <SelectTrigger id="edit-category-color">
                  <SelectValue placeholder={t.selectColor} />
                </SelectTrigger>
                <SelectContent>
                  {CALENDAR_COLOR_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <div className="flex items-center">
                        <div
                          className="w-4 h-4 rounded-full mr-2"
                          style={{
                            backgroundColor: getCategoryAccentColor(
                              option.value,
                            ),
                          }}
                        />
                        {t[option.labelKey]}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
              {t.cancel}
            </Button>
            <Button
              onClick={saveCategoryEdit}
              disabled={!editingCategoryName.trim()}
            >
              {t.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  )
}

export default function Sidebar({
  isCollapsed = false,
  onCollapseTransitionEnd,
  onEventClick,
  ...bodyProps
}: SidebarProps) {
  return (
    <div
      style={{ '--sidebar-calendar-width': '17rem' } as CSSProperties}
      className={cn(
        // `shrink-0`: without it a narrow window flex-shrinks the sidebar
        // below 247px and the fixed-cell mini calendar overflows its edge.
        // At comfortable widths flex never shrinks it, so this is inert —
        // the main area (`min-w-0 flex-1`) is the side that gives way.
        // `max-md:hidden`: below the 768px breakpoint the drawer (see
        // MobileSidebarDrawer) is the sidebar's only surface (ADR-0018).
        // Frosted glass: the shell beside it is a flat surface, so the
        // vibrancy has to be painted in — a translucent grey plate, a blur
        // pass for anything that scrolls beneath, and a soft ambient wash
        // drawn from the calendar accent so the frost has colour to pick up.
        'max-md:hidden relative isolate shrink-0 overflow-hidden border-r bg-surface-secondary/65 backdrop-blur-2xl backdrop-saturate-[1.8] transition-[width] duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] dark:bg-surface-secondary/60',
        isCollapsed
          ? 'w-0 border-transparent'
          : 'w-[247px] border-border/70',
      )}
      onTransitionEnd={(event) => {
        if (
          event.target === event.currentTarget &&
          event.propertyName === 'width'
        ) {
          onCollapseTransitionEnd?.()
        }
      }}
    >
      {/*
        The panel keeps its full width while the outer wrapper clips it, so
        the contents slide out with the curve instead of reflowing against a
        shrinking edge. `inert` takes the controls out of the tab order and
        accessibility tree for the whole animation, replacing the old
        `invisible` switch that made the panel vanish on the first frame.
      */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_0%_0%,color-mix(in_oklch,var(--cal-accent)_20%,transparent),transparent_62%),radial-gradient(90%_70%_at_100%_100%,color-mix(in_oklch,var(--ring)_12%,transparent),transparent_65%)] opacity-70 dark:opacity-40"
      />
      <div
        aria-hidden={isCollapsed || undefined}
        inert={isCollapsed || undefined}
        className={cn(
          // No opacity fade here: the curve is front-loaded, so a fade
          // finishes long before the clip does and the panel reads as
          // stuck on an empty strip. The clip alone reveals the slide.
          'relative h-full w-[247px] overflow-y-auto [transform:translateZ(0)] will-change-transform transition-transform duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)]',
          isCollapsed
            ? 'pointer-events-none -translate-x-10'
            : 'translate-x-0',
        )}
      >
        <SidebarBody
          {...bodyProps}
          highlights={
            onEventClick && <SidebarHighlights onEventClick={onEventClick} />
          }
        />
      </div>
    </div>
  )
}
