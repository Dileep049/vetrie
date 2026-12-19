import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, Coffee, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/utils/cn'
import { breakMinutes, tempId, toMinutes, toTime } from '../utils/setupUtils'
import { validateDivisionBreaks } from '../utils/breakValidation'
import { Field, Panel, TextInput } from './fields'
import type { BreakSlot } from '../types'
import styles from './DivisionBreaksPanel.module.css'

function suggestNextBreakSlot(breaks: BreakSlot[], dayStart: string, dayEnd: string): { start: string; end: string } {
  const duration = 15
  const minBound = dayStart ? toMinutes(dayStart) : toMinutes('08:00')
  const maxBound = dayEnd && toMinutes(dayEnd) > minBound ? toMinutes(dayEnd) : toMinutes('16:00')
  const validRanges = breaks
    .map((b) => ({ s: toMinutes(b.start), e: toMinutes(b.end) }))
    .filter((r) => r.e > r.s)

  const overlapsAny = (s: number, e: number) => validRanges.some((r) => s < r.e && r.s < e)

  const preferredStart = toMinutes('14:00')
  if (preferredStart >= minBound && preferredStart + duration <= maxBound && !overlapsAny(preferredStart, preferredStart + duration)) {
    return { start: '14:00', end: '14:15' }
  }

  for (let t = Math.max(minBound, toMinutes('09:30')); t + duration <= maxBound; t += 15) {
    if (!overlapsAny(t, t + duration)) {
      return { start: toTime(t), end: toTime(t + duration) }
    }
  }

  const latestEnd = validRanges.reduce((max, r) => Math.max(max, r.e), toMinutes('14:00'))
  const fallbackStart = Math.min(latestEnd, Math.max(minBound, maxBound - duration))
  return { start: toTime(fallbackStart), end: toTime(fallbackStart + duration) }
}

export interface DivisionBreaksPanelProps {
  breaks: BreakSlot[]
  dayStart: string
  dayEnd: string
  extraErrors?: string[]
  onChange: (nextBreaks: BreakSlot[]) => void
}

/**
 * Division-wise breaks editor displaying each break inside an individual
 * responsive rounded card with a full-width Break Name row and aligned time controls.
 */
export function DivisionBreaksPanel({
  breaks,
  dayStart,
  dayEnd,
  extraErrors = [],
  onChange,
}: DivisionBreaksPanelProps) {
  const [enteringIds, setEnteringIds] = useState<string[]>([])
  const [exitingIds, setExitingIds] = useState<string[]>([])
  const breaksRef = useRef(breaks)
  breaksRef.current = breaks
  const timersRef = useRef<number[]>([])

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((t) => window.clearTimeout(t))
    }
  }, [])

  const validation = useMemo(() => validateDivisionBreaks(breaks, dayStart, dayEnd), [breaks, dayStart, dayEnd])

  const patchBreak = (id: string, partial: Partial<BreakSlot>) => {
    onChange(breaks.map((b) => (b.id === id ? { ...b, ...partial } : b)))
  }

  const handleAddBreak = () => {
    const slot = suggestNextBreakSlot(breaks, dayStart, dayEnd)
    const nextBreak: BreakSlot = {
      id: tempId('brk'),
      label: breaks.length === 0 ? 'Short Break' : breaks.length === 1 ? 'Lunch Break' : 'Custom Break',
      start: slot.start,
      end: slot.end,
    }
    setEnteringIds((prev) => [...prev, nextBreak.id])
    onChange([...breaks, nextBreak])
    const timer = window.setTimeout(() => {
      setEnteringIds((prev) => prev.filter((id) => id !== nextBreak.id))
    }, 280)
    timersRef.current.push(timer)
  }

  const handleRemoveBreak = (id: string) => {
    if (exitingIds.includes(id)) return
    setExitingIds((prev) => [...prev, id])
    const timer = window.setTimeout(() => {
      setExitingIds((prev) => prev.filter((x) => x !== id))
      onChange(breaksRef.current.filter((b) => b.id !== id))
    }, 190)
    timersRef.current.push(timer)
  }

  return (
    <Panel
      title="Breaks (Division-Wise)"
      description="Manage breaks for this schedule."
      actions={
        <Button
          type="button"
          size="sm"
          onClick={handleAddBreak}
          className="h-9 rounded-xl border-0 bg-gradient-to-r from-[#062B55] via-[#07547B] to-[#00A8B5] px-4 font-semibold text-white shadow-[0_6px_16px_-4px_rgba(0,125,145,0.45)] transition-all duration-200 hover:brightness-105 hover:shadow-[0_10px_22px_-4px_rgba(0,168,181,0.5)] active:scale-[0.98]"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Break
        </Button>
      }
    >
      {breaks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#C7DCEB] bg-[#F7FBFE] px-4 py-8 text-center">
          <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#062B55]/10 to-[#00A8B5]/20 text-[#07547B]">
            <Coffee className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-[#071C3D]">No breaks configured</p>
          <p className="mt-0.5 text-xs text-[#4B6580]">Click + Break above to add Short Break, Lunch Break, or Custom Breaks.</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {breaks.map((b, idx) => {
            const cardErrors = validation.byId.get(b.id) ?? []
            const hasError = cardErrors.length > 0
            const mins = breakMinutes(b)
            const isEntering = enteringIds.includes(b.id)
            const isExiting = exitingIds.includes(b.id)

            return (
              <div
                key={b.id}
                className={cn(
                  'rounded-2xl border p-4 shadow-[0_2px_10px_-4px_rgba(6,43,85,0.08)]',
                  styles.breakCard,
                  isEntering && styles.breakCardEntering,
                  isExiting && styles.breakCardExiting,
                  hasError
                    ? 'border-red-300 bg-red-50/40'
                    : 'border-[#D5E5F1] bg-gradient-to-br from-white via-[#FCFEFF] to-[#F3F9FD] hover:border-[#9EC4DF] hover:shadow-[0_6px_18px_-6px_rgba(7,84,123,0.14)]',
                )}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-[#062B55] to-[#008C9E] text-xs font-bold text-white">
                      {idx + 1}
                    </span>
                    <span className="text-sm font-bold text-[#071C3D]">Break {idx + 1}</span>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums',
                      mins > 0
                        ? 'border border-[#BFE6EE] bg-[#E5F5FC] text-[#07547B]'
                        : 'border border-red-200 bg-red-100/80 text-red-700',
                    )}
                  >
                    {mins > 0 ? `${mins} min` : 'Invalid time'}
                  </span>
                </div>

                {/* Row 1: Full-width Break Name */}
                <div className="space-y-3">
                  <Field label="Break Name">
                    <TextInput
                      value={b.label}
                      placeholder="Enter break name (e.g., Short Break)"
                      onChange={(e) => patchBreak(b.id, { label: e.target.value })}
                      className={cn(
                        'w-full min-w-0 bg-white',
                        !b.label.trim() && 'border-red-300 focus:border-red-400 focus:ring-red-200',
                      )}
                    />
                  </Field>

                  {/* Row 2: Start Time, End Time, and Delete icon */}
                  <div className="grid grid-cols-1 gap-3 min-[440px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] min-[440px]:items-end">
                    <Field label="Start Time" className="min-w-0">
                      <TextInput
                        type="time"
                        value={b.start}
                        onChange={(e) => patchBreak(b.id, { start: e.target.value })}
                        className="w-full min-w-0 bg-white tabular-nums"
                      />
                    </Field>
                    <Field label="End Time" className="min-w-0">
                      <TextInput
                        type="time"
                        value={b.end}
                        onChange={(e) => patchBreak(b.id, { end: e.target.value })}
                        className={cn(
                          'w-full min-w-0 bg-white tabular-nums',
                          b.start && b.end && toMinutes(b.end) <= toMinutes(b.start) && 'border-red-300 focus:border-red-400 focus:ring-red-200',
                        )}
                      />
                    </Field>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`Remove Break ${idx + 1}`}
                      onClick={() => handleRemoveBreak(b.id)}
                      className="h-10 w-full justify-center gap-1.5 rounded-xl border border-[#F3D2D6] bg-white px-3 text-xs font-semibold text-[var(--color-danger)] transition-colors hover:border-red-300 hover:bg-red-50 min-[440px]:w-10 min-[440px]:px-0"
                    >
                      <Trash2 className="h-4 w-4 shrink-0" />
                      <span className="min-[440px]:hidden">Delete Break</span>
                    </Button>
                  </div>
                </div>

                {hasError && (
                  <div role="alert" className="mt-3 space-y-1 rounded-xl border border-red-200 bg-red-50/90 px-3 py-2 text-xs font-medium text-red-700">
                    {cardErrors.map((err) => (
                      <div key={err} className="flex items-start gap-1.5">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{err}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {extraErrors.length > 0 && (
        <div role="alert" className="mt-3 space-y-1 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-800">
          {extraErrors.map((err) => (
            <div key={err} className="flex items-start gap-1.5">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{err}</span>
            </div>
          ))}
        </div>
      )}
    </Panel>
  )
}
