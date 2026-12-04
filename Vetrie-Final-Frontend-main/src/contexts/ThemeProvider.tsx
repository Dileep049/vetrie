import { useEffect } from 'react'
import { useAppSelector } from '@/hooks/useAppStore'
import { selectActiveTheme } from '@/features/theme/store/themeSlice'
import { applyThemeToDocument } from '@/utils/theme'

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const activeTheme = useAppSelector(selectActiveTheme)

  useEffect(() => {
    applyThemeToDocument(activeTheme)
  }, [activeTheme])

  return <>{children}</>
}
