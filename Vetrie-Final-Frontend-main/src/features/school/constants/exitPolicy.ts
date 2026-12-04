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

export const EXIT_TYPE_LABELS: Record<ExitType, string> = {
  resignation: 'Resignation',
  retirement: 'Retirement',
  termination: 'Termination',
  contract_expiry: 'Contract expiry',
  absconding: 'Absconding',
  medical_separation: 'Medical separation',
}

export function defaultNoticePeriodDays(staffCategory?: string | null): number {
  return staffCategory === 'academic' ? 90 : 30
}

export function noticePeriodHint(staffCategory?: string | null): string {
  return staffCategory === 'academic' ? 'Academic: 30–90 days (default 90)' : 'Non-academic: 30–60 days (default 30)'
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return isoDate.slice(0, 10)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

export function defaultHandoverItems(staffCategory?: string | null): string[] {
  return staffCategory === 'academic'
    ? [...ACADEMIC_HANDOVER_ITEMS]
    : [...NON_ACADEMIC_HANDOVER_ITEMS]
}
