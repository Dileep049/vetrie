export function formatSchoolDisplayName(rawName?: string): string {
  const trimmed = String(rawName || '').trim()
  if (!trimmed) return ''
  return trimmed
    .split(/\s+/)
    .map((word) => {
      if (word.length > 1 && word === word.toUpperCase()) return word
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}
