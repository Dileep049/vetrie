import { useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { selectActiveTheme, setPaletteColors } from '@/features/theme/store/themeSlice'
import { APP_NAME, normalizeBrandName } from '@/constants/app'
import { isValidHexColor, readUserThemePref } from '@/utils/theme'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { setupService } from '../services/setupService'
import type { SchoolBranding } from '../types'
import { setupKeys, useBranding } from './useSetupData'

export const BRANDING_MANAGER_ROLES = ['admin', 'principal']

/** The signed-in user's school branding (super admins have no school, so they keep the platform defaults). */
export function useAppBranding() {
  const { user } = useAuth()
  const { data } = useBranding(!!user && user.role !== 'super_admin')
  return {
    branding: data,
    appName: data?.appName?.trim() ? normalizeBrandName(data.appName) : APP_NAME,
    logoUrl: resolveUploadUrl(data?.logoUrl),
    faviconUrl: resolveUploadUrl(data?.faviconUrl),
  }
}

export function useUpdateBranding() {
  const qc = useQueryClient()
  const schoolId = useAppSelector((s) => s.auth.user?.schoolId)
  return useMutation({
    mutationFn: (data: Partial<SchoolBranding>) => setupService.updateBranding(data),
    onSuccess: (data) => {
      qc.setQueryData(setupKeys.branding(schoolId), data)
      qc.invalidateQueries({ queryKey: setupKeys.all })
      toast.success('Branding saved')
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

function setFavicon(href: string) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  link.href = href
}

/** Applies the school's saved palette, app name and favicon once branding loads. */
export function useApplySchoolBranding() {
  const dispatch = useAppDispatch()
  const { user } = useAuth()
  const theme = useAppSelector(selectActiveTheme)
  const { branding, appName, faviconUrl } = useAppBranding()
  const palette = branding?.palette

  useEffect(() => {
    if (!palette?.primary || !palette.secondary || !palette.tertiary) return
    const colors = { primary: palette.primary, secondary: palette.secondary, tertiary: palette.tertiary }
    if (!Object.values(colors).every(isValidHexColor)) return
    // Do not clobber an explicit personal preference saved by the current user
    if (readUserThemePref(user?.id, user?.schoolId)) return
    const same =
      colors.primary.toUpperCase() === theme.primaryColor.toUpperCase() &&
      colors.secondary.toUpperCase() === theme.secondaryColor.toUpperCase() &&
      colors.tertiary.toUpperCase() === theme.tertiaryColor.toUpperCase()
    if (!same) dispatch(setPaletteColors(colors))
    // Only apply when the saved school palette or active user changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, palette?.primary, palette?.secondary, palette?.tertiary, user?.id, user?.schoolId])

  useEffect(() => {
    document.title = branding?.schoolName ? `${branding.schoolName} — ${appName}` : appName
  }, [branding?.schoolName, appName])

  useEffect(() => {
    if (faviconUrl) setFavicon(faviconUrl)
  }, [faviconUrl])
}
