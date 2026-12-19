import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { SchoolTheme, ThemeState } from '@/types/theme'
import { DEFAULT_THEME, PRESET_THEMES } from '@/constants/themes'
import { buildThemeFromPalette } from '@/utils/theme'

const initialState: ThemeState = {
  mode: 'light',
  activeThemeId: DEFAULT_THEME.id,
  themes: PRESET_THEMES,
}

const themeSlice = createSlice({
  name: 'theme',
  initialState,
  reducers: {
    setThemeMode: (state) => {
      state.mode = 'light'
    },
    setActiveTheme: (state, action: PayloadAction<string>) => {
      state.activeThemeId = action.payload
    },
    setPaletteColors: (
      state,
      action: PayloadAction<{ primary: string; secondary: string; tertiary: string }>,
    ) => {
      const active = state.themes.find((t) => t.id === state.activeThemeId) ?? DEFAULT_THEME
      const updated = buildThemeFromPalette(
        action.payload.primary,
        action.payload.secondary,
        action.payload.tertiary,
        active,
      )
      const index = state.themes.findIndex((t) => t.id === state.activeThemeId)
      if (index !== -1) {
        state.themes[index] = updated
      } else {
        state.themes.push(updated)
        state.activeThemeId = updated.id
      }
    },
    resetThemeToDefault: (state) => {
      state.activeThemeId = DEFAULT_THEME.id
      const index = state.themes.findIndex((t) => t.id === DEFAULT_THEME.id)
      if (index !== -1) {
        state.themes[index] = { ...DEFAULT_THEME }
      } else {
        state.themes.unshift({ ...DEFAULT_THEME })
      }
    },
    addTheme: (state, action: PayloadAction<SchoolTheme>) => {
      state.themes.push(action.payload)
    },
    updateTheme: (state, action: PayloadAction<SchoolTheme>) => {
      const index = state.themes.findIndex((t) => t.id === action.payload.id)
      if (index !== -1) {
        state.themes[index] = action.payload
      }
    },
    removeTheme: (state, action: PayloadAction<string>) => {
      state.themes = state.themes.filter((t) => t.id !== action.payload)
      if (state.activeThemeId === action.payload) {
        state.activeThemeId = DEFAULT_THEME.id
      }
    },
    setThemes: (state, action: PayloadAction<SchoolTheme[]>) => {
      state.themes = action.payload
    },
  },
})

export const {
  setThemeMode,
  setActiveTheme,
  setPaletteColors,
  resetThemeToDefault,
  addTheme,
  updateTheme,
  removeTheme,
  setThemes,
} = themeSlice.actions
export default themeSlice.reducer

export const selectActiveTheme = (state: { theme: ThemeState }): SchoolTheme => {
  const theme = state.theme.themes.find((t) => t.id === state.theme.activeThemeId) ?? DEFAULT_THEME
  // Migrate persisted legacy defaults automatically to current Vetriea Ocean light-sidebar theme
  if (
    theme.id === 'default' &&
    (theme.sidebarColor?.toUpperCase() === '#061B1A' ||
      theme.sidebarColor?.toUpperCase() === '#062B55' ||
      theme.primaryColor?.toUpperCase() === '#69F0EC')
  ) {
    return DEFAULT_THEME
  }
  if (!theme.tertiaryColor) {
    return {
      ...theme,
      tertiaryColor: theme.sidebarColor ?? DEFAULT_THEME.tertiaryColor,
      tertiaryForeground: theme.sidebarForeground ?? DEFAULT_THEME.tertiaryForeground,
    }
  }
  return theme
}
