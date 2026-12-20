import { createContext, useCallback, useContext, useEffect, useMemo } from 'react'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import {
  resetThemeToDefault,
  selectActiveTheme,
  selectThemeMode,
  setPaletteColors,
  setThemeMode,
} from '@/features/theme/store/themeSlice'
import type { SchoolTheme, ThemeMode } from '@/types/theme'
import { DEFAULT_THEME } from '@/constants/themes'
import {
  applyThemeToDocument,
  clearUserThemePref,
  isValidHexColor,
  normalizeHexColor,
  readUserThemePref,
  writeUserThemePref,
} from '@/utils/theme'

interface PaletteInput {
  primary: string
  secondary: string
  tertiary: string
}

interface ThemeContextValue {
  theme: SchoolTheme
  mode: ThemeMode
  isDark: boolean
  applyPalette: (palette: PaletteInput, persistPersonal?: boolean) => void
  setMode: (mode: ThemeMode) => void
  toggleMode: () => void
  resetToDefault: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch()
  const activeTheme = useAppSelector(selectActiveTheme)
  const mode = useAppSelector(selectThemeMode)
  const user = useAppSelector((state) => state.auth.user)

  // Always apply active CSS variables & dark/light class synchronously on theme/mode changes
  useEffect(() => {
    applyThemeToDocument(activeTheme, mode)
  }, [activeTheme, mode])

  // Isolate per-user / per-school personal preferences cleanly across logins/accounts
  useEffect(() => {
    const pref = readUserThemePref(user?.id, user?.schoolId)
    if (pref) {
      dispatch(
        setPaletteColors({
          primary: pref.primaryColor,
          secondary: pref.secondaryColor,
          tertiary: pref.tertiaryColor,
        }),
      )
      dispatch(setThemeMode(pref.mode))
    } else if (!user) {
      dispatch(resetThemeToDefault())
    }
  }, [dispatch, user?.id, user?.schoolId]) // eslint-disable-line react-hooks/exhaustive-deps

  const applyPalette = useCallback(
    (palette: PaletteInput, persistPersonal = true) => {
      const primary = normalizeHexColor(palette.primary, activeTheme.primaryColor)
      const secondary = normalizeHexColor(palette.secondary, activeTheme.secondaryColor)
      const tertiary = normalizeHexColor(palette.tertiary, activeTheme.tertiaryColor)
      if (![primary, secondary, tertiary].every(isValidHexColor)) return

      dispatch(setPaletteColors({ primary, secondary, tertiary }))
      if (persistPersonal) {
        writeUserThemePref(
          {
            primaryColor: primary,
            secondaryColor: secondary,
            tertiaryColor: tertiary,
            mode,
            updatedAt: new Date().toISOString(),
          },
          user?.id,
          user?.schoolId,
        )
      }
    },
    [activeTheme.primaryColor, activeTheme.secondaryColor, activeTheme.tertiaryColor, dispatch, mode, user?.id, user?.schoolId],
  )

  const setMode = useCallback(
    (nextMode: ThemeMode) => {
      dispatch(setThemeMode(nextMode))
      const existing = readUserThemePref(user?.id, user?.schoolId)
      writeUserThemePref(
        {
          primaryColor: existing?.primaryColor ?? activeTheme.primaryColor,
          secondaryColor: existing?.secondaryColor ?? activeTheme.secondaryColor,
          tertiaryColor: existing?.tertiaryColor ?? activeTheme.tertiaryColor,
          mode: nextMode,
          updatedAt: new Date().toISOString(),
        },
        user?.id,
        user?.schoolId,
      )
    },
    [activeTheme.primaryColor, activeTheme.secondaryColor, activeTheme.tertiaryColor, dispatch, user?.id, user?.schoolId],
  )

  const toggleMode = useCallback(() => {
    setMode(mode === 'dark' ? 'light' : 'dark')
  }, [mode, setMode])

  const resetToDefault = useCallback(() => {
    clearUserThemePref(user?.id, user?.schoolId)
    dispatch(resetThemeToDefault())
    applyThemeToDocument(DEFAULT_THEME, 'light')
  }, [dispatch, user?.id, user?.schoolId])

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: activeTheme,
      mode,
      isDark: mode === 'dark',
      applyPalette,
      setMode,
      toggleMode,
      resetToDefault,
    }),
    [activeTheme, mode, applyPalette, setMode, toggleMode, resetToDefault],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return ctx
}
