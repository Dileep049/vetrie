import { useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { loginSuccess, logout, setLoading, updateToken, updateUser } from '@/features/auth/store/authSlice'
import { authService } from '@/services/authService'
import { resetAuthRedirectFlag } from '@/services/api'
import type { ChangePasswordPayload, LoginCredentials, StudentOtpCredentials, UpdateMyProfilePayload } from '@/types/auth'
import { checkPermission } from '@/features/access-control/utils/permissionUtils'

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
        })
        resetAuthRedirectFlag()
        qc.clear()
        dispatch(loginSuccess(response))
        toast.success(`Welcome back, ${response.user.firstName}!`)
        const isSetupOwner = response.user.role === 'admin' || response.user.role === 'principal'
        if (response.user.role === 'student') {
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

  const signOut = useCallback(async () => {
    try {
      await authService.logout()
    } catch {
      // Even if token already expired on server, clear local session cleanly
    } finally {
      qc.clear()
      dispatch(logout())
      toast.success('Logged out successfully')
      navigate('/login', { replace: true })
    }
  }, [dispatch, navigate, qc])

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
