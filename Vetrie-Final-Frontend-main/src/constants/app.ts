export const APP_NAME = 'Vetriea Eduverse'
export const APP_TAGLINE = 'Enterprise Education Platform'
export const APP_VERSION = '1.0.0'

export const BRAND_COLORS = {
  primary: '#00A8B5',
  secondary: '#07547B',
  dark: '#062B55',
  turquoise: '#00C9CC',
  cyan: '#35E8F2',
  ice: '#E5F5FC',
  background: '#F2F8FC',
  text: '#071C3D',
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
