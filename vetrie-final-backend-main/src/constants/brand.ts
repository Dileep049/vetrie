export const BRAND_PARENT = 'Vetriea'
export const BRAND_PRODUCT = 'Eduverse'
export const BRAND_NAME = `${BRAND_PARENT} ${BRAND_PRODUCT}`

/**
 * Normalizes application branding strings so they consistently use "Vetriea Eduverse"
 * without duplicate prefixes such as "Vetriea Vetriea Eduverse".
 * Custom school names that do not reference "Eduverse" are left unchanged.
 */
export function normalizeBrandName(value?: string | null): string {
  const trimmed = value?.trim()
  if (!trimmed) return BRAND_NAME

  const deduped = trimmed
    .replace(/\b(?:Vetriea\s+){2,}/gi, `${BRAND_PARENT} `)
    .replace(/\b(?:Vetriea\s+)+(?=Eduverse\b)/gi, `${BRAND_PARENT} `)

  return deduped.replace(/\b(?:Vetriea\s+)?Eduverse\b/gi, BRAND_NAME)
}
