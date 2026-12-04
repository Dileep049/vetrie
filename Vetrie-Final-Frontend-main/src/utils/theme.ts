import type { SchoolTheme } from '@/types/theme'
import { DEFAULT_THEME } from '@/constants/themes'

const HEX_COLOR = /^#([0-9A-Fa-f]{6})$/

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR.test(value)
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
  const rgb = [channel(hex, 0), channel(hex, 1), channel(hex, 2)].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
}

export function pickForeground(hex: string): string {
  return luminance(hex) > 0.55 ? '#1E293B' : '#FFFFFF'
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

  return {
    ...base,
    primaryColor,
    primaryForeground: pickForeground(primaryColor),
    secondaryColor,
    secondaryForeground: pickForeground(secondaryColor),
    tertiaryColor,
    tertiaryForeground: pickForeground(tertiaryColor),
    sidebarColor: tertiaryColor,
    sidebarForeground: pickForeground(tertiaryColor) === '#FFFFFF' ? '#E2E8F0' : '#1E293B',
    navbarColor: '#FFFFFF',
    navbarForeground: '#1E293B',
    buttonColor: primaryColor,
    buttonForeground: pickForeground(primaryColor),
    hoverColor: adjustHexBrightness(primaryColor, -8),
    cardColor: '#FFFFFF',
    chartColors: [
      primaryColor,
      secondaryColor,
      tertiaryColor,
      adjustHexBrightness(secondaryColor, 20),
      adjustHexBrightness(primaryColor, 20),
    ],
    isDefault: base.isDefault,
  }
}

export function applyThemeToDocument(theme: SchoolTheme) {
  const root = document.documentElement
  root.classList.remove('dark')

  const vars: Record<string, string> = {
    '--color-primary': theme.primaryColor,
    '--color-primary-foreground': theme.primaryForeground ?? pickForeground(theme.primaryColor),
    '--color-secondary': theme.secondaryColor,
    '--color-secondary-foreground': theme.secondaryForeground ?? pickForeground(theme.secondaryColor),
    '--color-tertiary': theme.tertiaryColor,
    '--color-tertiary-foreground': theme.tertiaryForeground ?? pickForeground(theme.tertiaryColor),
    '--color-sidebar': theme.sidebarColor,
    '--color-sidebar-foreground': theme.sidebarForeground ?? '#E2E8F0',
    '--color-sidebar-accent': theme.secondaryColor,
    '--color-navbar': theme.navbarColor,
    '--color-navbar-foreground': theme.navbarForeground ?? '#1E293B',
    '--color-button': theme.buttonColor,
    '--color-button-foreground': theme.buttonForeground ?? pickForeground(theme.buttonColor),
    '--color-hover': theme.hoverColor,
    '--color-card': theme.cardColor,
    '--color-ring': theme.primaryColor,
  }

  if (theme.chartColors?.length) {
    theme.chartColors.forEach((color, i) => {
      vars[`--color-chart-${i + 1}`] = color
    })
  }

  Object.entries(vars).forEach(([key, value]) => {
    root.style.setProperty(key, value)
  })
}
