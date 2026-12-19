import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { loginSuccess, logout, setLoading, updateToken, updateUser } from '@/features/auth/store/authSlice'
import { authService } from '@/services/authService'
import type { ChangePasswordPayload, LoginCredentials, StudentOtpCredentials, UpdateMyProfilePayload } from '@/types/auth'
import { checkPermission } from '@/features/access-control/utils/permissionUtils'

export function useAuth() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { user, token, isAuthenticated, isLoading } = useAppSelector((state) => state.auth)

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
      dispatch(setLoading(true))
      try {
        const response = await authService.login(credentials)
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
      }
    },
    [dispatch, navigate],
  )

  const requestStudentOtp = useCallback(async (email: string) => {
    return authService.requestStudentOtp(email)
  }, [])

  const loginWithStudentOtp = useCallback(
    async (credentials: StudentOtpCredentials) => {
      dispatch(setLoading(true))
      try {
        const response = await authService.verifyStudentOtp(credentials)
        dispatch(loginSuccess(response))
        toast.success(`Welcome, ${response.user.firstName}!`)
        navigate('/my-profile')
        return response
      } catch (error) {
        dispatch(setLoading(false))
        throw error
      }
    },
    [dispatch, navigate],
  )

  const signOut = useCallback(async () => {
    try {
      await authService.logout()
      dispatch(logout())
      toast.success('Logged out successfully')
      navigate('/login')
    } catch {
      dispatch(logout())
      navigate('/login')
    }
  }, [dispatch, navigate])

  const uploadAvatar = useCallback(
    async (data: { imageBase64?: string; data?: string; mimeType?: string; avatarUrl?: string }) => {
      const res = await authService.uploadAvatar(data)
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
