import { useEffect, useRef } from 'react'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { loginSuccess, logout, updateUser } from '@/features/auth/store/authSlice'
import { authService } from '@/services/authService'
import { resetAuthRedirectFlag } from '@/services/api'

function isJwtExpired(token: string, skewSeconds = 15): boolean {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return true
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number }
    if (!payload.exp) return false
    return payload.exp * 1000 <= Date.now() + skewSeconds * 1000
  } catch {
    return true
  }
}

export function AuthSessionGuard() {
  const dispatch = useAppDispatch()
  const { isAuthenticated, token } = useAppSelector((state) => state.auth)
  const verifiedTokenRef = useRef<string | null>(null)

  useEffect(() => {
    if (!isAuthenticated || !token) {
      verifiedTokenRef.current = null
      return
    }
    if (verifiedTokenRef.current === token) return
    verifiedTokenRef.current = token

    let cancelled = false

    async function validateSession() {
      if (isJwtExpired(token!)) {
        try {
          const refreshed = await authService.refresh()
          if (!cancelled) {
            resetAuthRedirectFlag()
            dispatch(loginSuccess(refreshed))
          }
        } catch {
          if (!cancelled) {
            dispatch(logout())
          }
        }
        return
      }

      const current = await authService.getCurrentUser()
      if (!cancelled && current?.user) {
        dispatch(updateUser(current.user))
      }
    }

    void validateSession()

    return () => {
      cancelled = true
    }
  }, [dispatch, isAuthenticated, token])

  return null
}
