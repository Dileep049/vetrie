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
  sidebarColor: BRAND_COLORS.dark,
  sidebarForeground: '#E7F4FA',
  navbarColor: '#FFFFFF',
  navbarForeground: BRAND_COLORS.text,
  buttonColor: BRAND_COLORS.secondary,
  buttonForeground: '#FFFFFF',
  hoverColor: '#007780',
  cardColor: '#FFFFFF',
  chartColors: [
    BRAND_COLORS.primary,
    BRAND_COLORS.turquoise,
    BRAND_COLORS.secondary,
    '#10B981',
    '#F59E0B',
  ],
  isDefault: true,
}

export interface ThemePreset {
  id: string
  name: string
  description: string
  primary: string
  secondary: string
  tertiary: string
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'default',
    name: 'Vetriea Ocean',
    description: 'Signature deep navy and crisp turquoise palette',
    primary: '#008C95',
    secondary: '#082B4C',
    tertiary: '#061D35',
  },
  {
    id: 'royal-indigo',
    name: 'Royal Indigo',
    description: 'Academic violet accent with midnight indigo depth',
    primary: '#6D28D9',
    secondary: '#312E81',
    tertiary: '#1E1B4B',
  },
  {
    id: 'emerald-campus',
    name: 'Emerald Campus',
    description: 'Vibrant emerald highlight with evergreen slate',
    primary: '#059669',
    secondary: '#064E3B',
    tertiary: '#032B21',
  },
  {
    id: 'crimson-scholar',
    name: 'Crimson Scholar',
    description: 'Rich crimson accent paired with charcoal slate',
    primary: '#E11D48',
    secondary: '#1E293B',
    tertiary: '#0F172A',
  },
  {
    id: 'cobalt-horizon',
    name: 'Cobalt Horizon',
    description: 'Modern sapphire blue with deep marine tones',
    primary: '#0284C7',
    secondary: '#0C4A6E',
    tertiary: '#082F49',
  },
]

export const PRESET_THEMES: SchoolTheme[] = [DEFAULT_THEME]
