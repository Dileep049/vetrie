import type { SchoolTheme } from '@/types/theme'
import { BRAND_COLORS } from './app'

export const DEFAULT_THEME: SchoolTheme = {
  id: 'default',
  name: 'Vetriea Ocean',
  primaryColor: BRAND_COLORS.primary,
  primaryForeground: '#FFFFFF',
  secondaryColor: BRAND_COLORS.secondary,
  secondaryForeground: '#FFFFFF',
  tertiaryColor: BRAND_COLORS.dark,
  tertiaryForeground: '#E5F5FC',
  sidebarColor: '#FFFFFF',
  sidebarForeground: BRAND_COLORS.text,
  navbarColor: '#FFFFFF',
  navbarForeground: BRAND_COLORS.text,
  buttonColor: BRAND_COLORS.secondary,
  buttonForeground: '#FFFFFF',
  hoverColor: '#008C9E',
  cardColor: '#FFFFFF',
  chartColors: [
    '#00B4C2',
    '#07547B',
    '#10B981',
    '#F59E0B',
    '#6366F1',
  ],
  isDefault: true,
}

export const PRESET_THEMES: SchoolTheme[] = [DEFAULT_THEME]
