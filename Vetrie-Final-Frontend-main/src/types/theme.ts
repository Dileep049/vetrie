export type ThemeMode = 'light' | 'dark'

export interface SchoolTheme {
  id: string
  name: string
  tenantId?: string
  primaryColor: string
  primaryForeground?: string
  secondaryColor: string
  secondaryForeground?: string
  tertiaryColor: string
  tertiaryForeground?: string
  sidebarColor: string
  sidebarForeground?: string
  navbarColor: string
  navbarForeground?: string
  buttonColor: string
  buttonForeground?: string
  hoverColor: string
  cardColor: string
  chartColors: string[]
  isDefault?: boolean
  createdAt?: string
  updatedAt?: string
}

export interface ThemeState {
  mode: ThemeMode
  activeThemeId: string
  themes: SchoolTheme[]
}
