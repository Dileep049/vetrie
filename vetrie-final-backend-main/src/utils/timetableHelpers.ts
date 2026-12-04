export const INDEX_TO_DAY = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const

export const DAY_TO_INDEX: Record<string, number> = {
  monday: 0,
  tuesday: 1,
  wednesday: 2,
  thursday: 3,
  friday: 4,
  saturday: 5,
  sunday: 6,
}

export const DEFAULT_WORKING_DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]

const DAY_ALIASES: Array<{ index: number; tokens: string[] }> = [
  { index: 0, tokens: ['monday', 'mon'] },
  { index: 1, tokens: ['tuesday', 'tue', 'tues'] },
  { index: 2, tokens: ['wednesday', 'wed'] },
  { index: 3, tokens: ['thursday', 'thu', 'thur', 'thurs'] },
  { index: 4, tokens: ['friday', 'fri'] },
  { index: 5, tokens: ['saturday', 'sat'] },
  { index: 6, tokens: ['sunday', 'sun'] },
]

export interface BellScheduleLike {
  dayStart?: string
  dayEnd?: string
  lessonsPerDay?: number
  lessonMinutes?: number
  breaks?: Array<{ label: string; start: string; end: string }>
  assemblySlot?: string
  assemblyMinutes?: number
  assemblyPeriod?: number
  workingDays?: boolean[]
  dayTimings?: Array<{ dayIndex: number; enabled: boolean; dayStart?: string; dayEnd?: string }>
}

export function toMinutes(hhmm: string): number {
  const parts = String(hhmm || '').split(':').map(Number)
  if (parts.length !== 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return -1
  return parts[0] * 60 + parts[1]
}

export function toTimeString(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes))
  const h = Math.floor(mins / 60) % 24
  const m = mins % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function deriveWorkingDaysList(
  bell: BellScheduleLike | null | undefined,
  yearWeekends?: boolean[],
): string[] {
  if (bell?.dayTimings?.length) {
    const days = bell.dayTimings
      .filter((dt) => dt.enabled && dt.dayIndex >= 0 && dt.dayIndex <= 6)
      .sort((a, b) => a.dayIndex - b.dayIndex)
      .map((dt) => INDEX_TO_DAY[dt.dayIndex])
    if (days.length > 0) return days
  }
  if (Array.isArray(bell?.workingDays) && bell.workingDays.length === 7) {
    const days = bell.workingDays
      .map((enabled, idx) => (enabled ? INDEX_TO_DAY[idx] : null))
      .filter((d): d is (typeof INDEX_TO_DAY)[number] => Boolean(d))
    if (days.length > 0) return days
  }
  if (Array.isArray(yearWeekends) && yearWeekends.length === 7) {
    const days = yearWeekends
      .map((isWeekend, idx) => (!isWeekend ? INDEX_TO_DAY[idx] : null))
      .filter((d): d is (typeof INDEX_TO_DAY)[number] => Boolean(d))
    if (days.length > 0) return days
  }
  return [...DEFAULT_WORKING_DAYS]
}

export function computeBellPeriodTimes(
  bell: BellScheduleLike | null | undefined,
): Array<{ period: number; startTime: string; endTime: string }> {
  const lessons = Math.max(1, Math.min(bell?.lessonsPerDay || 8, 14))
  const lessonMinutes = Math.max(10, bell?.lessonMinutes || 40)
  const startMin = toMinutes(bell?.dayStart || '08:00')
  let cursor = startMin >= 0 ? startMin : 8 * 60

  const assemblyMin = bell?.assemblyMinutes || 20
  const hasAssembly = Boolean(bell?.assemblySlot?.trim())
  const assemblyPeriod = bell?.assemblyPeriod ?? 0
  if (hasAssembly && assemblyPeriod === 0) {
    cursor += assemblyMin
  }

  const pendingBreaks = [...(bell?.breaks || [])]
    .filter((b) => toMinutes(b.end) > toMinutes(b.start))
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))

  const result: Array<{ period: number; startTime: string; endTime: string }> = []
  for (let p = 1; p <= lessons; p += 1) {
    while (pendingBreaks.length > 0 && toMinutes(pendingBreaks[0].start) < cursor + lessonMinutes) {
      const brk = pendingBreaks.shift()!
      const bStart = Math.max(cursor, toMinutes(brk.start))
      const bEnd = bStart + Math.max(1, toMinutes(brk.end) - toMinutes(brk.start))
      cursor = bEnd
    }
    result.push({
      period: p,
      startTime: toTimeString(cursor),
      endTime: toTimeString(cursor + lessonMinutes),
    })
    cursor += lessonMinutes
  }
  return result
}

export function dutyAppliesToDay(pattern: string, dayOfWeek: string): boolean {
  const lower = pattern.toLowerCase().trim()
  if (!lower || lower === 'weekly') return true
  if (lower.includes('daily') || lower.includes('every day')) return true
  const dayIdx = DAY_TO_INDEX[dayOfWeek.toLowerCase()]
  if (lower.includes('weekday')) return dayIdx !== undefined && dayIdx <= 4

  const mentionedDays = new Set<number>()
  for (const alias of DAY_ALIASES) {
    if (alias.tokens.some((tok) => new RegExp(`\\b${tok}\\b`, 'i').test(lower))) {
      mentionedDays.add(alias.index)
    }
  }
  if (mentionedDays.size === 0) return true
  return dayIdx !== undefined && mentionedDays.has(dayIdx)
}

export function doesDutyClashWithSlot(
  duty: {
    dutyType: string
    dayPattern?: string
    slotsPerWeek: number
    notes?: string
  },
  dayOfWeek: string,
  period: number,
  startTime: string,
  endTime: string,
  bell: BellScheduleLike | null | undefined,
): { appliesToDay: boolean; hardClash: boolean; message: string } {
  const pattern = duty.dayPattern || ''
  if (!dutyAppliesToDay(pattern, dayOfWeek)) {
    return { appliesToDay: false, hardClash: false, message: '' }
  }

  const slotStart = toMinutes(startTime)
  const slotEnd = toMinutes(endTime)
  const combinedText = `${pattern} ${duty.notes || ''}`

  const explicitPeriods: number[] = []
  const periodRegex = /\b(?:p|period)\s*#?\s*(\d+)\b/gi
  let match: RegExpExecArray | null
  while ((match = periodRegex.exec(combinedText)) !== null) {
    explicitPeriods.push(Number(match[1]))
  }

  const timeRangeMatch = combinedText.match(/(\d{1,2}:\d{2})\s*[-–to]+\s*(\d{1,2}:\d{2})/i)
  let timeOverlaps = false
  if (timeRangeMatch && slotStart >= 0 && slotEnd > slotStart) {
    const dStart = toMinutes(timeRangeMatch[1])
    const dEnd = toMinutes(timeRangeMatch[2])
    if (dStart >= 0 && dEnd > dStart) {
      timeOverlaps = slotStart < dEnd && slotEnd > dStart
    }
  }

  const assemblyPeriod = bell?.assemblyPeriod && bell.assemblyPeriod > 0 ? bell.assemblyPeriod : 1
  const isMorningPeriodClash =
    (duty.dutyType === 'Morning Registration' && period === 1) ||
    (duty.dutyType === 'Assembly' && period === assemblyPeriod && Boolean(bell?.assemblySlot))

  const hardClash = explicitPeriods.includes(period) || timeOverlaps || isMorningPeriodClash
  const message = hardClash
    ? `Teacher has "${duty.dutyType}" duty (${pattern || 'Weekly'}) clashing with ${dayOfWeek} period ${period}`
    : `Teacher holds "${duty.dutyType}" duty (${duty.slotsPerWeek} slot(s)/wk, ${pattern || 'Weekly'})`

  return { appliesToDay: true, hardClash, message }
}
