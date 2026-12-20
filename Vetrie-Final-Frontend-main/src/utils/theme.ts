import type { SchoolTheme, ThemeMode } from '@/types/theme'
import { DEFAULT_THEME } from '@/constants/themes'

const HEX_COLOR = /^#([0-9A-Fa-f]{6})$/

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR.test(value.trim())
}

export function normalizeHexColor(value: string, fallback: string): string {
  const trimmed = value.trim()
  if (!trimmed.startsWith('#')) {
    const withHash = `#${trimmed}`
    if (isValidHexColor(withHash)) return withHash.toUpperCase()
  }
  if (isValidHexColor(trimmed)) return trimmed.toUpperCase()
  return fallback.toUpperCase()
}

function channel(hex: string, index: number): number {
  return Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16)
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`
}

export function hexToRgba(hex: string, alpha: number): string {
  if (!isValidHexColor(hex)) return `rgba(0, 140, 149, ${alpha})`
  return `rgba(${channel(hex, 0)}, ${channel(hex, 1)}, ${channel(hex, 2)}, ${alpha})`
}

export function mixHex(hexA: string, hexB: string, weightA: number): string {
  if (!isValidHexColor(hexA)) return hexB
  if (!isValidHexColor(hexB)) return hexA
  const w = Math.max(0, Math.min(1, weightA))
  const r = channel(hexA, 0) * w + channel(hexB, 0) * (1 - w)
  const g = channel(hexA, 1) * w + channel(hexB, 1) * (1 - w)
  const b = channel(hexA, 2) * w + channel(hexB, 2) * (1 - w)
  return toHex(r, g, b)
}

export function adjustHexBrightness(hex: string, amount: number): string {
  if (!isValidHexColor(hex)) return hex
  const factor = amount / 100
  const r = channel(hex, 0)
  const g = channel(hex, 1)
  const b = channel(hex, 2)
  if (factor < 0) {
    const scale = 1 + factor
    return toHex(r * scale, g * scale, b * scale)
  }
  return toHex(r + (255 - r) * factor, g + (255 - g) * factor, b + (255 - b) * factor)
}

function luminance(hex: string): number {
  if (!isValidHexColor(hex)) return 0
  const rgb = [channel(hex, 0), channel(hex, 1), channel(hex, 2)].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
}

export function pickForeground(hex: string): string {
  return luminance(hex) > 0.52 ? '#0B1F3A' : '#FFFFFF'
}

export function buildThemeFromPalette(
  primary: string,
  secondary: string,
  tertiary: string,
  base: SchoolTheme = DEFAULT_THEME,
): SchoolTheme {
  const primaryColor = normalizeHexColor(primary, base.primaryColor)
  const secondaryColor = normalizeHexColor(secondary, base.secondaryColor)
  const tertiaryColor = normalizeHexColor(tertiary, base.tertiaryColor)
  const accentColor = mixHex('#FFFFFF', primaryColor, 0.28)

  return {
    ...base,
    primaryColor,
    primaryForeground: pickForeground(primaryColor),
    secondaryColor,
    secondaryForeground: pickForeground(secondaryColor),
    tertiaryColor,
    tertiaryForeground: pickForeground(tertiaryColor),
    sidebarColor: tertiaryColor,
    sidebarForeground: pickForeground(tertiaryColor),
    navbarColor: '#FFFFFF',
    navbarForeground: '#0B1F3A',
    buttonColor: primaryColor,
    buttonForeground: pickForeground(primaryColor),
    hoverColor: adjustHexBrightness(primaryColor, -10),
    cardColor: '#FFFFFF',
    chartColors: [
      primaryColor,
      accentColor,
      secondaryColor,
      '#10B981',
      '#F59E0B',
    ],
    isDefault:
      primaryColor === DEFAULT_THEME.primaryColor &&
      secondaryColor === DEFAULT_THEME.secondaryColor &&
      tertiaryColor === DEFAULT_THEME.tertiaryColor,
  }
}

export interface StoredUserThemePref {
  primaryColor: string
  secondaryColor: string
  tertiaryColor: string
  mode: ThemeMode
  updatedAt: string
}

export function getUserThemeStorageKey(userId?: string, schoolId?: string): string {
  return `vetrie_theme_pref:${schoolId || 'platform'}:${userId || 'guest'}`
}

export function readUserThemePref(userId?: string, schoolId?: string): StoredUserThemePref | null {
  try {
    const raw = localStorage.getItem(getUserThemeStorageKey(userId, schoolId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredUserThemePref>
    if (
      parsed.primaryColor &&
      parsed.secondaryColor &&
      parsed.tertiaryColor &&
      isValidHexColor(parsed.primaryColor) &&
      isValidHexColor(parsed.secondaryColor) &&
      isValidHexColor(parsed.tertiaryColor)
    ) {
      return {
        primaryColor: parsed.primaryColor.toUpperCase(),
        secondaryColor: parsed.secondaryColor.toUpperCase(),
        tertiaryColor: parsed.tertiaryColor.toUpperCase(),
        mode: parsed.mode === 'dark' ? 'dark' : 'light',
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      }
    }
    return null
  } catch {
    return null
  }
}

export function writeUserThemePref(
  pref: StoredUserThemePref,
  userId?: string,
  schoolId?: string,
): void {
  try {
    localStorage.setItem(getUserThemeStorageKey(userId, schoolId), JSON.stringify(pref))
  } catch {
    // ignore storage quota errors
  }
}

export function clearUserThemePref(userId?: string, schoolId?: string): void {
  try {
    localStorage.removeItem(getUserThemeStorageKey(userId, schoolId))
  } catch {
    // ignore
  }
}

export function applyThemeToDocument(theme: SchoolTheme, mode: ThemeMode = 'light') {
  const root = document.documentElement
  const isDark = mode === 'dark'

  root.classList.toggle('dark', isDark)
  root.dataset.themeMode = mode

  const primary = normalizeHexColor(theme.primaryColor, DEFAULT_THEME.primaryColor)
  const secondary = normalizeHexColor(theme.secondaryColor, DEFAULT_THEME.secondaryColor)
  const tertiary = normalizeHexColor(theme.tertiaryColor, DEFAULT_THEME.tertiaryColor)

  const accent = mixHex('#FFFFFF', primary, 0.28)
  const accentBright = mixHex('#FFFFFF', primary, 0.45)
  const tertiaryDeep = adjustHexBrightness(tertiary, -22)
  const primaryHover = adjustHexBrightness(primary, -10)
  const secondaryHover = adjustHexBrightness(secondary, -10)
  const sidebarFg = pickForeground(tertiary)

  const vars: Record<string, string> = {
    '--color-primary': primary,
    '--color-primary-foreground': pickForeground(primary),
    '--color-primary-hover': primaryHover,
    '--color-primary-soft': hexToRgba(primary, isDark ? 0.22 : 0.11),
    '--color-primary-soft-strong': hexToRgba(primary, isDark ? 0.32 : 0.18),
    '--color-primary-border': hexToRgba(primary, isDark ? 0.45 : 0.32),
    '--color-primary-glow': hexToRgba(primary, 0.42),

    '--color-secondary': secondary,
    '--color-secondary-foreground': pickForeground(secondary),
    '--color-secondary-hover': secondaryHover,
    '--color-secondary-soft': hexToRgba(secondary, isDark ? 0.26 : 0.09),
    '--color-secondary-border': hexToRgba(secondary, isDark ? 0.45 : 0.24),
    '--color-secondary-shadow': hexToRgba(secondary, 0.48),

    '--color-tertiary': tertiary,
    '--color-tertiary-foreground': sidebarFg,
    '--color-tertiary-deep': tertiaryDeep,
    '--color-tertiary-overlay': hexToRgba(tertiary, isDark ? 0.72 : 0.56),

    '--color-accent': accent,
    '--color-accent-bright': accentBright,
    '--color-accent-soft': hexToRgba(accent, isDark ? 0.24 : 0.14),
    '--color-teal': primary,
    '--color-turquoise': accent,
    '--color-cyan': accent,
    '--color-navy': secondary,
    '--color-navy-dark': tertiary,
    '--color-dark': tertiaryDeep,
    '--color-ice': isDark ? hexToRgba(primary, 0.18) : mixHex(primary, '#FFFFFF', 0.1),

    '--color-sidebar': tertiary,
    '--color-sidebar-foreground': sidebarFg,
    '--color-sidebar-muted': hexToRgba(sidebarFg, 0.76),
    '--color-sidebar-accent': primary,
    '--color-sidebar-border': hexToRgba(accent, 0.2),

    '--color-button': primary,
    '--color-button-foreground': pickForeground(primary),
    '--color-hover': primaryHover,
    '--color-ring': accent,

    '--color-background': isDark ? '#071320' : mixHex(primary, '#F4FAFD', 0.05),
    '--color-surface-subtle': isDark ? '#0C1D30' : mixHex(primary, '#E8F4FA', 0.09),
    '--color-surface-elevated': isDark ? '#102740' : '#FFFFFF',
    '--color-card': isDark ? '#0E2238' : '#FFFFFF',
    '--color-card-foreground': isDark ? '#EEF6FF' : '#0B1F3A',
    '--color-foreground': isDark ? '#EEF6FF' : '#0B1F3A',
    '--color-muted': isDark ? '#A4BDD6' : '#52677D',
    '--color-muted-foreground': isDark ? '#7E9AB6' : '#748CA3',
    '--color-border': isDark ? '#1C3957' : mixHex(secondary, '#DAE8F4', 0.08),
    '--color-input': isDark ? '#234568' : mixHex(secondary, '#CFE2F1', 0.1),
    '--color-navbar': isDark ? 'rgba(11, 29, 49, 0.92)' : 'rgba(255, 255, 255, 0.92)',
    '--color-navbar-foreground': isDark ? '#EEF6FF' : '#0B1F3A',

    '--color-brand-gradient': `linear-gradient(135deg, ${tertiary} 0%, ${secondary} 48%, ${primary} 100%)`,
    '--color-brand-gradient-r': `linear-gradient(90deg, ${tertiary} 0%, ${secondary} 50%, ${primary} 100%)`,
    '--color-brand-gradient-active': `linear-gradient(90deg, ${secondary} 0%, ${primary} 100%)`,
  }

  const charts = theme.chartColors?.length ? theme.chartColors : [primary, accent, secondary, '#10B981', '#F59E0B']
  charts.forEach((color, i) => {
    vars[`--color-chart-${i + 1}`] = color
  })

  Object.entries(vars).forEach(([key, value]) => {
    root.style.setProperty(key, value)
  })
}
