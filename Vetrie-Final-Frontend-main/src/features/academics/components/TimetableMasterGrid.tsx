import { useMemo, useState } from 'react'
import {
  DAY_LABELS,
  DEFAULT_WORKING_DAYS,
  type DayOfWeek,
  type TimetableSlot,
} from '../types/timetable'
import { Button, Skeleton } from '@/components/ui'
import { cn } from '@/utils/cn'

interface CatalogRow {
  classId: string
  sectionId: string
  class: string
  section: string
}

interface TimetableMasterGridProps {
  slots: TimetableSlot[]
  catalog: CatalogRow[]
  workingDays?: DayOfWeek[]
  lessonsPerDay?: number
  isLoading?: boolean
  onSlotClick?: (slot: TimetableSlot) => void
}

export function TimetableMasterGrid({
  slots,
  catalog,
  workingDays = DEFAULT_WORKING_DAYS,
  lessonsPerDay,
  isLoading,
  onSlotClick,
}: TimetableMasterGridProps) {
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(workingDays[0] ?? 'monday')

  const activeDay = workingDays.includes(selectedDay) ? selectedDay : (workingDays[0] ?? 'monday')

  const daySlots = useMemo(
    () => slots.filter((s) => s.dayOfWeek === activeDay),
    [slots, activeDay],
  )

  const periods = useMemo(() => {
    const slotPeriods = slots.map((s) => s.period)
    const maxP = Math.max(lessonsPerDay ?? 0, ...(slotPeriods.length ? slotPeriods : [0]))
    if (maxP <= 0) return []
    return Array.from({ length: maxP }, (_, i) => i + 1)
  }, [slots, lessonsPerDay])

  const classRows = useMemo(() => {
    const keys = new Set<string>()
    const list: Array<{ key: string; class: string; section: string }> = []
    for (const c of catalog) {
      const k = `${c.class}::${c.section}`
      if (!keys.has(k)) {
        keys.add(k)
        list.push({ key: k, class: c.class, section: c.section })
      }
    }
    for (const s of slots) {
      const k = `${s.class}::${s.section}`
      if (!keys.has(k)) {
        keys.add(k)
        list.push({ key: k, class: s.class, section: s.section })
      }
    }
    return list
  }, [catalog, slots])

  const cellMap = useMemo(() => {
    const map = new Map<string, TimetableSlot>()
    for (const s of daySlots) {
      map.set(`${s.class}::${s.section}::${s.period}`, s)
    }
    return map
  }, [daySlots])

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-xl" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <span className="text-xs font-medium text-[var(--color-muted)] mr-1">Day:</span>
        {workingDays.map((day) => (
          <Button
            key={day}
            size="sm"
            variant={activeDay === day ? 'default' : 'outline'}
            onClick={() => setSelectedDay(day)}
            className="capitalize"
          >
            {DAY_LABELS[day] ?? day}
          </Button>
        ))}
      </div>

      {classRows.length === 0 || periods.length === 0 ? (
        <p className="py-12 text-center text-sm text-[var(--color-muted)]">
          No classes or periods available to render the school-wide master grid.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#D8E7F3] bg-white">
          <table className="w-full min-w-[780px] border-collapse text-xs">
            <thead>
              <tr className="bg-[#F4F9FD] border-b border-[#D8E7F3]">
                <th className="sticky left-0 z-10 bg-[#F4F9FD] px-3.5 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-[#425D78] w-32 border-r border-[#D8E7F3]">
                  Class / Sec
                </th>
                {periods.map((p) => (
                  <th key={p} className="px-2 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-[#425D78]">
                    P{p}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F1F8]">
              {classRows.map((row) => (
                <tr key={row.key} className="odd:bg-white even:bg-[#FAFDFE]">
                  <td className="sticky left-0 z-10 bg-white px-3.5 py-2.5 font-bold text-[#071C3D] border-r border-[#D8E7F3] whitespace-nowrap">
                    {row.class}-{row.section}
                  </td>
                  {periods.map((p) => {
                    const slot = cellMap.get(`${row.key}::${p}`)
                    return (
                      <td key={p} className="p-1 align-top min-w-[110px]">
                        {slot ? (
                          <button
                            type="button"
                            onClick={() => onSlotClick?.(slot)}
                            disabled={!onSlotClick}
                            className={cn(
                              'w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-1.5 text-left transition-all',
                              onSlotClick && 'hover:border-[var(--color-primary)] hover:shadow-sm',
                            )}
                          >
                            <p className="font-semibold truncate">{slot.subject}</p>
                            <p className="text-[10px] text-[var(--color-muted)] truncate">{slot.teacherName}</p>
                            {slot.room && (
                              <p className="text-[10px] text-[var(--color-secondary)] truncate">{slot.room}</p>
                            )}
                          </button>
                        ) : (
                          <div className="h-11 rounded-lg border border-dashed border-[var(--color-border)]/40" />
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
