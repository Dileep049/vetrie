import axios from 'axios'
import { API_BASE_URL } from '@/constants/app'
import { store } from '@/store'
import { logout, loginSuccess } from '@/features/auth/store/authSlice'

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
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

let isRefreshing = false
let refreshQueue: Array<(token: string) => void> = []

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config

    if (error.response?.status === 401 && !original._retry) {
      if (original.url?.includes('/auth/login') || original.url?.includes('/auth/refresh')) {
        return Promise.reject(error)
      }

      if (isRefreshing) {
        return new Promise((resolve) => {
          refreshQueue.push((token: string) => {
            original.headers.Authorization = `Bearer ${token}`
            resolve(api(original))
          })
        })
      }

      original._retry = true
      isRefreshing = true

      try {
        const res = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true },
        )
        const { token, user } = res.data.data
        store.dispatch(loginSuccess({ user, token }))
        refreshQueue.forEach((cb) => cb(token))
        refreshQueue = []
        original.headers.Authorization = `Bearer ${token}`
        return api(original)
      } catch {
        store.dispatch(logout())
        window.location.href = '/login'
        return Promise.reject(error)
      } finally {
        isRefreshing = false
      }
    }

    return Promise.reject(error)
  },
)
