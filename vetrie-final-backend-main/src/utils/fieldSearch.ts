export const filterCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

export function resolveAllowlistedSearchBy(raw: unknown, allowed: ReadonlySet<string>): string {
  if (typeof raw !== 'string') return 'all'
  const key = raw.trim()
  return allowed.has(key) ? key : 'all'
}

/** Case-insensitive partial substring match for names, emails, and free text. */
export function matchesTextPartial(val: unknown, queryLower: string): boolean {
  if (val == null || !queryLower) return false
  return String(val).toLowerCase().includes(queryLower)
}

/** Case-insensitive exact match on trimmed value for IDs (admissionNumber, rollNumber, employeeId, etc.). */
export function matchesIdExact(val: unknown, queryLower: string): boolean {
  if (val == null || !queryLower) return false
  return String(val).trim().toLowerCase() === queryLower
}

/** Case-insensitive exact match for dropdown / catalog selections (class, section, department, status, etc.). */
export function matchesSelectExact(val: unknown, queryLower: string): boolean {
  if (val == null || !queryLower) return false
  return String(val).trim().toLowerCase() === queryLower
}

/** Phone number match supporting formatted and unformatted phone strings. */
export function matchesPhone(val: unknown, queryLower: string): boolean {
  if (val == null || !queryLower) return false
  const text = String(val).trim().toLowerCase()
  if (text.includes(queryLower)) return true
  const qDigits = queryLower.replace(/\D/g, '')
  const vDigits = text.replace(/\D/g, '')
  return qDigits.length >= 3 && vDigits.includes(qDigits)
}

/** Date match on leading YYYY-MM-DD component. */
export function matchesDateExact(val: unknown, queryLower: string): boolean {
  if (val == null || !queryLower) return false
  return String(val).trim().slice(0, 10) === queryLower.slice(0, 10)
}

/** Maps user-friendly employee type query values to canonical staffCategory / employmentType tokens. */
export function matchesEmployeeType(
  staffCategory: unknown,
  employmentType: unknown,
  designationCategory: unknown,
  queryLower: string,
): boolean {
  const normalized = queryLower.replace(/[\s_-]+/g, '')
  const check = (val: unknown) => {
    if (val == null) return false
    const raw = String(val).trim().toLowerCase()
    const compact = raw.replace(/[\s_-]+/g, '')
    return raw === queryLower || compact === normalized
  }
  if (check(staffCategory) || check(employmentType) || check(designationCategory)) return true
  if (normalized === 'teaching' || normalized === 'teachingstaff' || normalized === 'academic') {
    return check(staffCategory === 'academic' ? 'academic' : undefined) || check(employmentType === 'teaching' ? 'teaching' : undefined)
  }
  if (normalized === 'nonteaching' || normalized === 'nonacademic' || normalized === 'support') {
    return check(staffCategory === 'non_academic' ? 'non_academic' : undefined) || check(employmentType === 'non_teaching' ? 'non_teaching' : undefined)
  }
  if (normalized === 'admin' || normalized === 'administration') {
    return (
      check(staffCategory === 'administration' ? 'administration' : undefined) ||
      check(employmentType === 'administration' ? 'administration' : undefined) ||
      check(employmentType === 'admin' ? 'admin' : undefined) ||
      check(designationCategory === 'administration' ? 'administration' : undefined)
    )
  }
  return false
}
