import { createContext, useContext } from 'react'
import type { SchoolTheme, ThemeMode } from '@/types/theme'

export interface PaletteInput {
  primary: string
  secondary: string
  tertiary: string
}

export interface ThemeContextValue {
  theme: SchoolTheme
  mode: ThemeMode
  isDark: boolean
  applyPalette: (palette: PaletteInput, persistPersonal?: boolean) => void
  setMode: (mode: ThemeMode) => void
  toggleMode: () => void
  resetToDefault: () => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return ctx
}
