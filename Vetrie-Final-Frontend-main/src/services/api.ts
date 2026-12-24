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

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config as (typeof error.config & { _retry?: boolean }) | undefined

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
          if (!window.location.pathname.startsWith('/login')) {
            window.location.replace('/login')
          }
        }
        return Promise.reject(error)
      }
    }

    return Promise.reject(error)
  },
)
