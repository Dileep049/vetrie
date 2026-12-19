import { Pencil, Plus, Trash2 } from 'lucide-react'
import {
  DAY_LABELS,
  DEFAULT_WORKING_DAYS,
  type DayOfWeek,
  type TimetableSlot,
} from '../types/timetable'
import { Skeleton } from '@/components/ui'

interface PeriodTiming {
  startTime: string
  endTime: string
}

interface TimetableGridProps {
  slots: TimetableSlot[]
  days?: DayOfWeek[]
  lessonsPerDay?: number
  canEdit?: boolean
  periodTimings?: Record<number, PeriodTiming>
  showClassSection?: boolean
  emptyMessage?: string
  isLoading?: boolean
  onSlotClick?: (slot: TimetableSlot) => void
  onDeleteSlot?: (slot: TimetableSlot) => void
  onEmptyCellClick?: (day: DayOfWeek, period: number) => void
}

export function TimetableGrid({
  slots,
  days = DEFAULT_WORKING_DAYS,
  lessonsPerDay,
  canEdit = false,
  periodTimings,
  showClassSection = false,
  emptyMessage = 'No timetable slots for this view. Add slots to build the schedule.',
  isLoading,
  onSlotClick,
  onDeleteSlot,
  onEmptyCellClick,
}: TimetableGridProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    )
  }

  const slotPeriodNumbers = slots.map((s) => s.period)
  const effectiveLessonsPerDay = lessonsPerDay && lessonsPerDay > 0 ? lessonsPerDay : canEdit ? 6 : 0
  const maxPeriod = Math.max(
    effectiveLessonsPerDay,
    ...(slotPeriodNumbers.length ? slotPeriodNumbers : [0]),
  )
  const periods =
    effectiveLessonsPerDay > 0
      ? Array.from({ length: maxPeriod }, (_, i) => i + 1)
      : [...new Set(slotPeriodNumbers)].sort((a, b) => a - b)

  const slotMap = new Map<string, TimetableSlot[]>()
  slots.forEach((s) => {
    const key = `${s.dayOfWeek}-${s.period}`
    const arr = slotMap.get(key) ?? []
    arr.push(s)
    slotMap.set(key, arr)
  })

  if (periods.length === 0 || (slots.length === 0 && !canEdit && !lessonsPerDay)) {
    return (
      <p className="text-center text-sm text-[var(--color-muted)] py-12">
        {emptyMessage}
      </p>
    )
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-[#D8E7F3] bg-white">
      <table className="w-full min-w-[640px] border-collapse">
        <thead>
          <tr className="border-b border-[#D8E7F3] bg-[#F4F9FD]">
            <th className="p-3 text-left text-[11px] font-bold uppercase tracking-wider text-[#425D78] w-24">
              Period
            </th>
            {days.map((day) => (
              <th key={day} className="p-3 text-center text-[11px] font-bold uppercase tracking-wider text-[#425D78]">
                {DAY_LABELS[day]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E8F1F8]">
          {periods.map((period) => {
            const sample = slots.find((s) => s.period === period)
            const timing = sample
              ? { startTime: sample.startTime, endTime: sample.endTime }
              : periodTimings?.[period]
            return (
              <tr key={period}>
                <td className="p-2 align-top">
                  <div className="text-xs font-medium">P{period}</div>
                  {timing && (
                    <div className="text-[10px] text-[var(--color-muted)]">
                      {timing.startTime}–{timing.endTime}
                    </div>
                  )}
                </td>
                {days.map((day) => {
                  const cellSlots = slotMap.get(`${day}-${period}`) ?? []
                  return (
                    <td key={day} className="p-1 align-top">
                      {cellSlots.length > 0 ? (
                        <div className="space-y-1">
                          {cellSlots.map((slot) => (
                            <div
                              key={slot.id}
                              onClick={() => canEdit && onSlotClick?.(slot)}
                              role={canEdit && onSlotClick ? 'button' : undefined}
                              tabIndex={canEdit && onSlotClick ? 0 : undefined}
                              onKeyDown={(e) => {
                                if (canEdit && onSlotClick && (e.key === 'Enter' || e.key === ' ')) {
                                  e.preventDefault()
                                  onSlotClick(slot)
                                }
                              }}
                              className={`group relative w-full text-left rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-2 transition-all ${
                                canEdit && onSlotClick
                                  ? 'cursor-pointer hover:border-[var(--color-primary)] hover:shadow-sm'
                                  : ''
                              }`}
                            >
                              {canEdit && (onSlotClick || onDeleteSlot) && (
                                <div className="flex items-center gap-1.5 float-right ml-1">
                                  {onSlotClick && (
                                    <button
                                      type="button"
                                      aria-label="Edit slot"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        onSlotClick(slot)
                                      }}
                                      className="rounded p-1 text-[var(--color-muted)] hover:bg-[var(--color-primary)]/10 hover:text-[var(--color-primary)] transition-colors"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </button>
                                  )}
                                  {onDeleteSlot && (
                                    <button
                                      type="button"
                                      aria-label="Delete slot"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        onDeleteSlot(slot)
                                      }}
                                      className="rounded p-1 text-[var(--color-muted)] hover:bg-[var(--color-danger)]/10 hover:text-[var(--color-danger)] transition-colors"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              )}
                              <p className="text-xs font-semibold truncate">{slot.subject}</p>
                              {showClassSection && (
                                <p className="text-[10px] font-medium text-[var(--color-secondary)] truncate">
                                  Class {slot.class}-{slot.section}
                                </p>
                              )}
                              <p className="text-[10px] text-[var(--color-muted)] truncate">
                                {slot.teacherName}
                              </p>
                              {slot.room && (
                                <p className="text-[10px] text-[var(--color-muted)] truncate">{slot.room}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : canEdit && onEmptyCellClick ? (
                        <button
                          type="button"
                          onClick={() => onEmptyCellClick(day, period)}
                          className="group flex h-14 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-[var(--color-border)]/70 text-[11px] font-medium text-[var(--color-muted)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 hover:text-[var(--color-primary)] transition-colors"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add</span>
                        </button>
                      ) : (
                        <div className="h-14 rounded-lg border border-dashed border-[var(--color-border)]/50" />
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function TimetableMobileList({
  slots,
  days = DEFAULT_WORKING_DAYS,
  canEdit = false,
  showClassSection = false,
  onSlotClick,
  onDeleteSlot,
  onEmptyDayClick,
}: {
  slots: TimetableSlot[]
  days?: DayOfWeek[]
  canEdit?: boolean
  showClassSection?: boolean
  onSlotClick?: (slot: TimetableSlot) => void
  onDeleteSlot?: (slot: TimetableSlot) => void
  onEmptyDayClick?: (day: DayOfWeek) => void
}) {
  const grouped = days.reduce<Record<string, TimetableSlot[]>>((acc, day) => {
    acc[day] = slots.filter((s) => s.dayOfWeek === day).sort((a, b) => a.period - b.period)
    return acc
  }, {})

  return (
    <div className="space-y-4">
      {days.map((day) => {
        const daySlots = grouped[day] ?? []
        if (!daySlots.length && !canEdit) return null
        return (
          <div key={day}>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold capitalize">{day}</h3>
              {canEdit && onEmptyDayClick && (
                <button
                  type="button"
                  onClick={() => onEmptyDayClick(day)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)]"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              )}
            </div>
            {daySlots.length === 0 ? (
              <p className="text-xs text-[var(--color-muted)] rounded-lg border border-dashed border-[var(--color-border)] p-3">
                No slots scheduled
              </p>
            ) : (
              <div className="space-y-2">
                {daySlots.map((slot) => (
                  <div
                    key={slot.id}
                    onClick={() => canEdit && onSlotClick?.(slot)}
                    role={canEdit && onSlotClick ? 'button' : undefined}
                    className={`w-full text-left rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-3 transition-colors ${
                      canEdit && onSlotClick ? 'cursor-pointer hover:border-[var(--color-primary)]' : ''
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="font-medium">{slot.subject}</p>
                        {showClassSection && (
                          <p className="text-xs font-medium text-[var(--color-secondary)]">
                            Class {slot.class}-{slot.section}
                          </p>
                        )}
                        <p className="text-xs text-[var(--color-muted)]">
                          {slot.teacherName}{slot.room ? ` · ${slot.room}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-xs text-[var(--color-muted)] mr-1">
                          P{slot.period} · {slot.startTime}
                        </span>
                        {canEdit && onSlotClick && (
                          <button
                            type="button"
                            aria-label="Edit slot"
                            onClick={(e) => {
                              e.stopPropagation()
                              onSlotClick(slot)
                            }}
                            className="rounded p-1 text-[var(--color-muted)] hover:text-[var(--color-primary)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canEdit && onDeleteSlot && (
                          <button
                            type="button"
                            aria-label="Delete slot"
                            onClick={(e) => {
                              e.stopPropagation()
                              onDeleteSlot(slot)
                            }}
                            className="rounded p-1 text-[var(--color-muted)] hover:text-[var(--color-danger)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
