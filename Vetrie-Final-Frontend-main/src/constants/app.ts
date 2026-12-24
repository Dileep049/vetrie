export const BRAND_PARENT = 'Vetriea'
export const BRAND_PRODUCT = 'Eduverse'
export const APP_NAME = `${BRAND_PARENT} ${BRAND_PRODUCT}`
export const APP_TAGLINE = 'Enterprise Education Platform'
export const APP_VERSION = '1.0.0'

/**
 * Normalizes application brand strings so "Eduverse" always displays as "Vetriea Eduverse"
 * while preventing duplicate prefixes like "Vetriea Vetriea Eduverse".
 * Leaves custom school names untouched when they do not reference "Eduverse".
 */
export function normalizeBrandName(value?: string | null): string {
  const trimmed = value?.trim()
  if (!trimmed) return APP_NAME

  const deduped = trimmed
    .replace(/\b(?:Vetriea\s+){2,}/gi, `${BRAND_PARENT} `)
    .replace(/\b(?:Vetriea\s+)+(?=Eduverse\b)/gi, `${BRAND_PARENT} `)

  return deduped.replace(/\b(?:Vetriea\s+)?Eduverse\b/gi, APP_NAME)
}

export function withBrandFallback(schoolName?: string | null, suffix = ''): string {
  const trimmed = schoolName?.trim()
  if (trimmed) return trimmed
  return suffix ? `${APP_NAME} ${suffix.trim()}` : APP_NAME
}

export const BRAND_COLORS = {
  primary: '#008C95',
  secondary: '#082B4C',
  dark: '#061D35',
  turquoise: '#00C9D2',
  cyan: '#35E8F2',
  ice: '#E5F5FC',
  background: '#EDF6FA',
  text: '#0B1F3A',
  success: '#16A34A',
  warning: '#F59E0B',
  danger: '#EF4444',
} as const

export const STORAGE_KEYS = {
  AUTH: 'vetrie_auth',
  THEME: 'vetrie_theme',
  UI: 'vetrie_ui',
} as const

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:5000/api'
