export const APP_NAME = 'VETRIE'
export const APP_TAGLINE = 'Enterprise School ERP Platform'
export const APP_VERSION = '1.0.0'

export const BRAND_COLORS = {
  primary: '#69F0EC',
  secondary: '#0D6B68',
  dark: '#061B1A',
  background: '#F7FAFC',
  text: '#1E293B',
  success: '#16A34A',
  warning: '#F59E0B',
  danger: '#EF4444',
} as const

export const STORAGE_KEYS = {
  AUTH: 'vetrie_auth',
  THEME: 'vetrie_theme',
  UI: 'vetrie_ui',
} as const

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api'
