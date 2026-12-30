import { useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { loginSuccess, logout, setLoading, updateToken, updateUser } from '@/features/auth/store/authSlice'
import { authService } from '@/services/authService'
import { resetAuthRedirectFlag } from '@/services/api'
import type {
  ChangePasswordPayload,
  LoginCredentials,
  StudentLoginCredentials,
  StudentOtpCredentials,
  UpdateMyProfilePayload,
} from '@/types/auth'
import { checkPermission } from '@/features/access-control/utils/permissionUtils'

const SCHOOL_SCOPED_STORAGE_PREFIXES = ['vetrie_setup_draft_', 'vetrie_setup_', 'setup_cursor_']
const PORTAL_SESSION_KEY = 'vetrie_school_portal_session'
const PORTAL_RETURN_SLUG_KEY = 'vetrie_portal_return_slug'

function setPortalReturnSlug(slug?: string) {
  if (typeof window === 'undefined') return
  try {
    const clean = slug?.trim()
    if (clean) {
      window.localStorage.setItem(PORTAL_RETURN_SLUG_KEY, clean)
    } else {
      window.localStorage.removeItem(PORTAL_RETURN_SLUG_KEY)
    }
  } catch {
    // ignore storage restriction
  }
}

export function getPortalReturnSlug(): string {
  if (typeof window === 'undefined') return ''
  try {
    return window.localStorage.getItem(PORTAL_RETURN_SLUG_KEY)?.trim() || ''
  } catch {
    return ''
  }
}

function clearClientSessionCaches(options?: { preserveSchoolPortal?: boolean }) {
  if (typeof window === 'undefined') return
  let preservedPortalRaw: string | null = null
  if (options?.preserveSchoolPortal) {
    try {
      preservedPortalRaw = window.sessionStorage?.getItem(PORTAL_SESSION_KEY) ?? null
    } catch {
      preservedPortalRaw = null
    }
  }
  try {
    window.sessionStorage?.clear()
    if (options?.preserveSchoolPortal && preservedPortalRaw) {
      window.sessionStorage?.setItem(PORTAL_SESSION_KEY, preservedPortalRaw)
    }
  } catch {
    // ignore storage restriction
  }
  try {
    const keysToRemove: string[] = []
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i)
      if (!k) continue
      if (SCHOOL_SCOPED_STORAGE_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        keysToRemove.push(k)
      }
      if (!options?.preserveSchoolPortal && k === PORTAL_RETURN_SLUG_KEY) {
        keysToRemove.push(k)
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k))
  } catch {
    // ignore storage restriction
  }
  try {
    if ('caches' in window) {
      void window.caches
        .keys()
        .then((keys) => Promise.all(keys.map((key) => window.caches.delete(key))))
        .catch(() => {})
    }
  } catch {
    // ignore CacheStorage restriction
  }
}

export function useAuth() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { user, token, isAuthenticated, isLoading } = useAppSelector((state) => state.auth)
  const loginInFlightRef = useRef(false)

  const invalidateAvatarQueries = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['school'] })
    qc.invalidateQueries({ queryKey: ['students'] })
    qc.invalidateQueries({ queryKey: ['student'] })
    qc.invalidateQueries({ queryKey: ['academics'] })
    qc.invalidateQueries({ queryKey: ['attendance'] })
    qc.invalidateQueries({ queryKey: ['auth'] })
  }, [qc])

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      if (loginInFlightRef.current) return undefined
      loginInFlightRef.current = true
      dispatch(setLoading(true))
      try {
        const response = await authService.login({
          email: credentials.email.trim().toLowerCase(),
          password: credentials.password,
          ...(credentials.schoolCode?.trim()
            ? { schoolCode: credentials.schoolCode.trim().toUpperCase() }
            : {}),
          ...(credentials.schoolId?.trim() ? { schoolId: credentials.schoolId.trim() } : {}),
          ...(credentials.schoolSlug?.trim() ? { schoolSlug: credentials.schoolSlug.trim() } : {}),
          ...(credentials.expectedRole?.trim()
            ? { expectedRole: credentials.expectedRole.trim() }
            : {}),
        })
        resetAuthRedirectFlag()
        const enteredViaPortal = Boolean(credentials.schoolSlug?.trim())
        clearClientSessionCaches({ preserveSchoolPortal: enteredViaPortal })
        setPortalReturnSlug(
          enteredViaPortal
            ? response.user.schoolSlug || credentials.schoolSlug?.trim()
            : undefined,
        )
        qc.clear()
        dispatch(loginSuccess(response))
        toast.success(`Welcome back, ${response.user.firstName}!`)
        const isSetupOwner = response.user.role === 'admin' || response.user.role === 'principal'
        if (response.user.mustChangePassword) {
          navigate('/first-login-password')
        } else if (response.user.role === 'super_admin') {
          navigate('/super-admin')
        } else if (response.user.role === 'student') {
          navigate('/my-profile')
        } else if (isSetupOwner && response.user.isSetupCompleted === false) {
          navigate('/setup')
        } else {
          navigate('/dashboard')
        }
        return response
      } catch (error) {
        dispatch(setLoading(false))
        throw error
      } finally {
        loginInFlightRef.current = false
      }
    },
    [dispatch, navigate, qc],
  )

  const requestStudentOtp = useCallback(async (email: string) => {
    return authService.requestStudentOtp(email.trim().toLowerCase())
  }, [])

  const loginStudent = useCallback(
    async (credentials: StudentLoginCredentials) => {
      if (loginInFlightRef.current) return undefined
      loginInFlightRef.current = true
      dispatch(setLoading(true))
      try {
        const response = await authService.studentLogin({
          ...(credentials.schoolCode?.trim()
            ? { schoolCode: credentials.schoolCode.trim().toUpperCase() }
            : {}),
          ...(credentials.schoolId?.trim() ? { schoolId: credentials.schoolId.trim() } : {}),
          ...(credentials.schoolSlug?.trim() ? { schoolSlug: credentials.schoolSlug.trim() } : {}),
          ...(credentials.expectedRole?.trim()
            ? { expectedRole: credentials.expectedRole.trim() }
            : {}),
          identifier: credentials.identifier.trim(),
          password: credentials.password,
        })
        resetAuthRedirectFlag()
        const enteredViaPortal = Boolean(credentials.schoolSlug?.trim())
        clearClientSessionCaches({ preserveSchoolPortal: enteredViaPortal })
        setPortalReturnSlug(
          enteredViaPortal
            ? response.user.schoolSlug || credentials.schoolSlug?.trim()
            : undefined,
        )
        qc.clear()
        dispatch(loginSuccess(response))
        toast.success(`Welcome, ${response.user.firstName}!`)
        if (response.user.mustChangePassword) {
          navigate('/first-login-password')
        } else {
          navigate(response.user.studentId ? '/my-profile' : '/dashboard')
        }
        return response
      } catch (error) {
        dispatch(setLoading(false))
        throw error
      } finally {
        loginInFlightRef.current = false
      }
    },
    [dispatch, navigate, qc],
  )

  const loginWithStudentOtp = useCallback(
    async (credentials: StudentOtpCredentials) => {
      if (loginInFlightRef.current) return undefined
      loginInFlightRef.current = true
      dispatch(setLoading(true))
      try {
        const response = await authService.verifyStudentOtp({
          email: credentials.email.trim().toLowerCase(),
          code: credentials.code.trim(),
        })
        resetAuthRedirectFlag()
        clearClientSessionCaches()
        qc.clear()
        dispatch(loginSuccess(response))
        toast.success(`Welcome, ${response.user.firstName}!`)
        navigate('/my-profile')
        return response
      } catch (error) {
        dispatch(setLoading(false))
        throw error
      } finally {
        loginInFlightRef.current = false
      }
    },
    [dispatch, navigate, qc],
  )

  const signOut = useCallback(
    async (options?: { exitSchool?: boolean }) => {
      const exitSchool = Boolean(options?.exitSchool)
      const portalReturnSlug = !exitSchool && user?.role !== 'super_admin' ? getPortalReturnSlug() : ''
      const preservePortal = Boolean(portalReturnSlug) && !exitSchool

      try {
        await authService.logout()
      } catch {
        // Even if token already expired on server, clear local session cleanly
      } finally {
        clearClientSessionCaches({ preserveSchoolPortal: preservePortal })
        if (!preservePortal) {
          setPortalReturnSlug(undefined)
        }
        qc.clear()
        dispatch(logout())
        if (exitSchool) {
          toast.success('Exited school portal')
          navigate('/login', { replace: true })
        } else if (portalReturnSlug) {
          toast.success('Logged out successfully')
          navigate(`/school/${encodeURIComponent(portalReturnSlug)}/login`, { replace: true })
        } else {
          toast.success('Logged out successfully')
          navigate('/login', { replace: true })
        }
      }
    },
    [dispatch, navigate, qc, user?.role],
  )

  const uploadAvatar = useCallback(
    async (
      data: { imageBase64?: string; data?: string; mimeType?: string; avatarUrl?: string },
      onUploadProgress?: (percent: number) => void,
    ) => {
      const res = await authService.uploadAvatar(data, onUploadProgress)
      const nextAvatarUrl =
        res?.avatarUrl ?? res?.user?.avatarUrl ?? res?.user?.avatar ?? undefined
      dispatch(
        updateUser({
          ...(res?.user ?? {}),
          ...(nextAvatarUrl ? { avatar: nextAvatarUrl, avatarUrl: nextAvatarUrl } : {}),
        }),
      )
      invalidateAvatarQueries()
      return res
    },
    [dispatch, invalidateAvatarQueries],
  )

  const removeAvatar = useCallback(async () => {
    const res = await authService.removeAvatar()
    dispatch(
      updateUser({
        ...(res?.user ?? {}),
        avatar: undefined,
        avatarUrl: null,
      }),
    )
    invalidateAvatarQueries()
    return res
  }, [dispatch, invalidateAvatarQueries])

  const changePassword = useCallback(
    async (payload: ChangePasswordPayload) => {
      const res = await authService.changePassword(payload)
      if (res?.token) {
        dispatch(updateToken(res.token))
      }
      dispatch(
        updateUser({
          ...(res?.user ?? {}),
          mustChangePassword: false,
        }),
      )
      return res
    },
    [dispatch],
  )

  const updateProfile = useCallback(
    async (payload: UpdateMyProfilePayload) => {
      const res = await authService.updateMyProfile(payload)
      if (res?.user) {
        dispatch(updateUser(res.user))
      }
      invalidateAvatarQueries()
      return res
    },
    [dispatch, invalidateAvatarQueries],
  )

  const hasRole = useCallback(
    (roles: string | string[]) => {
      if (!user) return false
      const roleList = Array.isArray(roles) ? roles : [roles]
      return roleList.includes(user.role)
    },
    [user],
  )

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false
      if (user.role === 'super_admin') return true
      return checkPermission(user.permissions, permission)
    },
    [user],
  )

  return {
    user,
    token,
    isAuthenticated,
    isLoading,
    login,
    loginStudent,
    requestStudentOtp,
    loginWithStudentOtp,
    logout: signOut,
    uploadAvatar,
    removeAvatar,
    changePassword,
    updateProfile,
    hasRole,
    hasPermission,
  }
}
