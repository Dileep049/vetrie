import { toMinutes } from './setupUtils'
import type { BreakSlot } from '../types'

export interface BreakValidationResult {
  byId: Map<string, string[]>
  errors: string[]
}

/**
 * Validates every break slot in a single division/schedule for empty names,
 * invalid start/end ordering, school-hour boundaries, and overlapping intervals.
 */
export function validateDivisionBreaks(
  breaks: BreakSlot[],
  dayStart: string,
  dayEnd: string,
): BreakValidationResult {
  const byId = new Map<string, string[]>()
  const errors: string[] = []
  const addIssue = (id: string, msg: string) => {
    const existing = byId.get(id) ?? []
    if (!existing.includes(msg)) {
      existing.push(msg)
      byId.set(id, existing)
    }
    if (!errors.includes(msg)) errors.push(msg)
  }

  const schoolStart = toMinutes(dayStart)
  const schoolEnd = toMinutes(dayEnd)
  const hasSchoolHours = Boolean(dayStart && dayEnd && schoolEnd > schoolStart)

  const labelFor = (b: BreakSlot, idx: number) => b.label.trim() || `Break ${idx + 1}`

  breaks.forEach((b, idx) => {
    const name = labelFor(b, idx)
    if (!b.label.trim()) {
      addIssue(b.id, `Break ${idx + 1}: Break Name is required.`)
    }
    if (!b.start || !b.end) {
      addIssue(b.id, `${name}: Start Time and End Time are required.`)
      return
    }
    const startMin = toMinutes(b.start)
    const endMin = toMinutes(b.end)
    if (endMin <= startMin) {
      addIssue(b.id, `${name}: End Time must be later than Start Time.`)
    } else if (hasSchoolHours && (startMin < schoolStart || endMin > schoolEnd)) {
      addIssue(b.id, `${name}: must fall within school hours (${dayStart}–${dayEnd}).`)
    }
  })

  for (let i = 0; i < breaks.length; i += 1) {
    const a = breaks[i]
    if (!a.start || !a.end) continue
    const aStart = toMinutes(a.start)
    const aEnd = toMinutes(a.end)
    if (aEnd <= aStart) continue

    for (let j = i + 1; j < breaks.length; j += 1) {
      const b = breaks[j]
      if (!b.start || !b.end) continue
      const bStart = toMinutes(b.start)
      const bEnd = toMinutes(b.end)
      if (bEnd <= bStart) continue

      if (aStart < bEnd && bStart < aEnd) {
        const aName = labelFor(a, i)
        const bName = labelFor(b, j)
        addIssue(a.id, `Overlaps with Break ${j + 1} (${bName}).`)
        addIssue(b.id, `Overlaps with Break ${i + 1} (${aName}).`)
      }
    }
  }

  return { byId, errors }
}
