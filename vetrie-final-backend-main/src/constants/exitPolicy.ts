export const EXIT_TYPES = [
  'resignation',
  'retirement',
  'termination',
  'contract_expiry',
  'absconding',
  'medical_separation',
] as const

export type ExitType = (typeof EXIT_TYPES)[number]

export const ACADEMIC_HANDOVER_ITEMS = [
  'Lesson plans',
  'Student records',
  'Exams',
  'Reports',
  'Gradebook entries',
] as const

export const NON_ACADEMIC_HANDOVER_ITEMS = [
  'MIS data',
  'Processes',
  'Vendor details',
] as const

export function defaultNoticePeriodDays(staffCategory?: string | null): number {
  return staffCategory === 'academic' ? 90 : 30
}

export function clampNoticePeriodDays(staffCategory: string | null | undefined, days: number): number {
  if (!Number.isFinite(days) || days < 1) {
    return defaultNoticePeriodDays(staffCategory)
  }
  if (staffCategory === 'academic') return Math.min(90, Math.max(30, Math.round(days)))
  return Math.min(60, Math.max(30, Math.round(days)))
}

export function isExitType(value: string): value is ExitType {
  return (EXIT_TYPES as readonly string[]).includes(value)
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return isoDate.slice(0, 10)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}
