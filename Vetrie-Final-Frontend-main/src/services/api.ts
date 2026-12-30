import axios from 'axios'
import { API_BASE_URL } from '@/constants/app'
import { store } from '@/store'
import { logout, loginSuccess } from '@/features/auth/store/authSlice'
import type { AuthResponse } from '@/types/auth'

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 20000,
  withCredentials: true,
})

export interface SchoolScopeOverride {
  tenantId: string
  schoolId: string
}

let scopeOverride: SchoolScopeOverride | null = null

/** Lets a super admin act on one school's data (e.g. while running its setup). */
export function setSchoolScopeOverride(scope: SchoolScopeOverride | null) {
  scopeOverride = scope
}

export function getSchoolScopeOverride() {
  return scopeOverride
}

const PUBLIC_OR_CREDENTIAL_AUTH_PATHS = [
  '/auth/login',
  '/auth/student/login',
  '/auth/school-access',
  '/auth/school-portal',
  '/auth/school-code',
  '/auth/verify-school-code',
  '/auth/setup-password',
  '/auth/forgot-password',
  '/auth/refresh',
  '/auth/logout',
  '/auth/student/request-otp',
  '/auth/student/verify-otp',
  '/auth/change-password',
]

function isNonRefreshableAuthRequest(url?: string): boolean {
  if (!url) return false
  return PUBLIC_OR_CREDENTIAL_AUTH_PATHS.some((segment) => url.includes(segment))
}

api.interceptors.request.use((config) => {
  const token = store.getState().auth.token
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  const user = store.getState().auth.user
  const tenantId = user?.tenantId
  if (tenantId) {
    config.headers['X-Tenant-Id'] = tenantId
  }
  if (scopeOverride && user?.role === 'super_admin' && !config.url?.startsWith('/super-admin')) {
    config.params = { ...(config.params ?? {}), ...scopeOverride }
  }
  return config
})

let refreshPromise: Promise<AuthResponse> | null = null
let sessionCleanupHandled = false

export function resetAuthRedirectFlag() {
  sessionCleanupHandled = false
}

function resolveSessionExpiredRedirect(forceMainLogin = false): string {
  if (typeof window === 'undefined') return '/login'
  if (forceMainLogin) {
    try {
      window.localStorage.removeItem('vetrie_portal_return_slug')
      window.sessionStorage.removeItem('vetrie_school_portal_session')
    } catch {
      // ignore storage restriction
    }
    return '/login'
  }
  try {
    const slug = window.localStorage.getItem('vetrie_portal_return_slug')?.trim()
    if (slug) return `/school/${encodeURIComponent(slug)}/login`
  } catch {
    // ignore storage restriction
  }
  return '/login'
}

function isOnLoginPage(): boolean {
  if (typeof window === 'undefined') return false
  const p = window.location.pathname
  return p.startsWith('/login') || (/^\/school\/[^/]+\/login$/i.test(p))
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config as (typeof error.config & { _retry?: boolean }) | undefined
    const errorCode = (error.response?.data as { code?: string } | undefined)?.code

    if (
      (errorCode === 'SCHOOL_INACTIVE' || errorCode === 'ACCOUNT_INACTIVE' || errorCode === 'SESSION_REVOKED') &&
      !isNonRefreshableAuthRequest(original?.url)
    ) {
      if (!sessionCleanupHandled) {
        sessionCleanupHandled = true
        store.dispatch(logout())
        if (!isOnLoginPage()) {
          window.location.replace(resolveSessionExpiredRedirect(errorCode === 'SCHOOL_INACTIVE'))
        }
      }
      return Promise.reject(error)
    }

    if (error.response?.status === 401 && original && !original._retry) {
      if (isNonRefreshableAuthRequest(original.url)) {
        return Promise.reject(error)
      }

      const authState = store.getState().auth
      if (!authState.token && !authState.isAuthenticated) {
        return Promise.reject(error)
      }

      original._retry = true

      try {
        refreshPromise ??= axios
          .post<{ data: AuthResponse }>(
            `${API_BASE_URL}/auth/refresh`,
            {},
            { withCredentials: true, timeout: 30000 },
          )
          .then((res) => res.data.data)
          .finally(() => {
            refreshPromise = null
          })
        const { token, user } = await refreshPromise
        sessionCleanupHandled = false
        store.dispatch(loginSuccess({ user, token }))
        original.headers.Authorization = `Bearer ${token}`
        return api(original)
      } catch {
        if (!sessionCleanupHandled) {
          sessionCleanupHandled = true
          store.dispatch(logout())
          if (!isOnLoginPage()) {
            window.location.replace(resolveSessionExpiredRedirect())
          }
        }
        return Promise.reject(error)
      }
    }

    return Promise.reject(error)
  },
)
