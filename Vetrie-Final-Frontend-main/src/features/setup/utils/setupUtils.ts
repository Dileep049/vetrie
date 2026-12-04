import { resourceService, type ResourceName } from '../services/setupService'
import type { BellSchedule, BreakSlot } from '../types'

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

/** Client-side ids for rows that have not been saved yet. */
export function tempId(prefix: string) {
  return `tmp-${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

export const isTemp = (id: string | undefined) => !!id && id.startsWith('tmp-')

export function toMinutes(t: string): number {
  const [h, m] = String(t || '0:0').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export function toTime(mins: number): string {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function breakMinutes(brk: BreakSlot): number {
  return Math.max(0, toMinutes(brk.end) - toMinutes(brk.start))
}

export function sectionShortName(gradeName: string, index: number): string {
  const letter = String.fromCharCode(65 + index)
  if (gradeName === 'Pre-K') return `Pre-K ${letter}`
  if (/^K\d$/.test(gradeName)) return `${gradeName}${letter}`
  const num = gradeName.match(/(\d+)/)
  if (num) return `${num[1]}${letter}`
  return `${gradeName} ${letter}`
}

export function floorLabel(index: number): string {
  if (index === 0) return 'Ground floor'
  const suffix = index === 1 ? 'st' : index === 2 ? 'nd' : index === 3 ? 'rd' : 'th'
  return `${index}${suffix} floor`
}

export function blockLetter(blockName: string): string {
  const stripped = blockName.replace(/block/i, '').trim()
  return (stripped[0] ?? blockName[0] ?? 'B').toUpperCase()
}

export function roomNumber(blockName: string, floorLevel: number, seq: number): string {
  return `${blockLetter(blockName)}-${floorLevel}-${String(seq).padStart(2, '0')}`
}

export type PeriodSlot = {
  label: string
  start: string
  end: string
  kind: 'lesson' | 'break' | 'assembly'
}

export function generatePeriods(config: Pick<
  BellSchedule,
  'dayStart' | 'lessonsPerDay' | 'lessonMinutes' | 'breaks' | 'assemblySlot' | 'assemblyMinutes'
>): PeriodSlot[] {
  const slots: PeriodSlot[] = []
  let cursor = toMinutes(config.dayStart)
  const assembly = config.assemblyMinutes || 20

  if (config.assemblySlot) {
    slots.push({ label: config.assemblySlot || 'Assembly', start: toTime(cursor), end: toTime(cursor + assembly), kind: 'assembly' })
    cursor += assembly
  }

  const pending = [...config.breaks]
    .filter((b) => toMinutes(b.end) > toMinutes(b.start))
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))

  const lessons = Math.max(0, Math.min(config.lessonsPerDay, 16))
  const lessonMinutes = Math.max(1, config.lessonMinutes)
  for (let period = 1; period <= lessons; period += 1) {
    while (pending.length > 0 && toMinutes(pending[0].start) < cursor + lessonMinutes) {
      const brk = pending.shift()!
      const start = Math.max(cursor, toMinutes(brk.start))
      const end = start + breakMinutes(brk)
      slots.push({ label: brk.label, start: toTime(start), end: toTime(end), kind: 'break' })
      cursor = end
    }
    slots.push({ label: `Period ${period}`, start: toTime(cursor), end: toTime(cursor + lessonMinutes), kind: 'lesson' })
    cursor += lessonMinutes
  }
  return slots
}

export function computedDayEnd(config: Parameters<typeof generatePeriods>[0]): string {
  const slots = generatePeriods(config)
  return slots.length ? slots[slots.length - 1].end : config.dayStart
}

function stripForCompare(obj: Record<string, unknown>) {
  const { createdAt: _c, updatedAt: _u, _id, tenantId: _t, schoolId: _s, ...rest } = obj
  void _c; void _u; void _id; void _t; void _s
  return rest
}

/**
 * Persists a locally edited collection: creates rows with temp ids, updates changed rows,
 * deletes rows that were removed. Returns a temp-id → saved-id map for follow-up writes.
 */
export async function syncCollection<T extends { id: string }>(
  resource: ResourceName,
  saved: T[],
  draft: T[],
  toPayload: (item: T) => Record<string, unknown> = (item) => item as unknown as Record<string, unknown>,
): Promise<Map<string, string>> {
  const idMap = new Map<string, string>()
  const draftIds = new Set(draft.map((d) => d.id))
  for (const old of saved) {
    if (!draftIds.has(old.id)) await resourceService.remove(resource, old.id)
  }
  const savedById = new Map(saved.map((s) => [s.id, s]))
  for (const item of draft) {
    const payload = toPayload(item)
    if (isTemp(item.id)) {
      const { id: _id, ...rest } = payload
      void _id
      const created = await resourceService.create<{ id: string }>(resource, rest)
      idMap.set(item.id, created.id)
      continue
    }
    const before = savedById.get(item.id)
    const changed =
      !before ||
      JSON.stringify(stripForCompare(toPayload(before) as Record<string, unknown>)) !==
        JSON.stringify(stripForCompare(payload))
    if (changed) await resourceService.update(resource, item.id, payload)
  }
  return idMap
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export function staffName(staff: Array<{ id: string; name: string }>, id?: string) {
  if (!id) return '—'
  return staff.find((s) => s.id === id)?.name ?? '—'
}
