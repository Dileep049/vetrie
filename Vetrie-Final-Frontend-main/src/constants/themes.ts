import type { SchoolTheme } from '@/types/theme'
import { BRAND_COLORS } from './app'

export const DEFAULT_THEME: SchoolTheme = {
  id: 'default',
  name: 'Vetrie Teal',
  primaryColor: BRAND_COLORS.primary,
  primaryForeground: BRAND_COLORS.dark,
  secondaryColor: BRAND_COLORS.secondary,
  secondaryForeground: '#FFFFFF',
  tertiaryColor: BRAND_COLORS.dark,
  tertiaryForeground: '#E2E8F0',
  sidebarColor: BRAND_COLORS.dark,
  sidebarForeground: '#E2E8F0',
  navbarColor: '#FFFFFF',
  navbarForeground: BRAND_COLORS.text,
  buttonColor: BRAND_COLORS.primary,
  buttonForeground: BRAND_COLORS.dark,
  hoverColor: '#5CE0DC',
  cardColor: '#FFFFFF',
  chartColors: [
    BRAND_COLORS.primary,
    BRAND_COLORS.secondary,
    BRAND_COLORS.success,
    BRAND_COLORS.warning,
    '#8B5CF6',
  ],
  isDefault: true,
}

export const PRESET_THEMES: SchoolTheme[] = [DEFAULT_THEME]
