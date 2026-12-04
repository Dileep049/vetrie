import type { LoginCredentials, StudentOtpCredentials, AuthResponse } from '@/types/auth'
import { apiDelete, apiGet, apiPost } from '@/lib/http'

export const authService = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    return apiPost<AuthResponse>('/auth/login', credentials)
  },

  async requestStudentOtp(email: string): Promise<{ message: string; devOtp?: string }> {
    return apiPost('/auth/student/request-otp', { email })
  },

  async verifyStudentOtp(credentials: StudentOtpCredentials): Promise<AuthResponse> {
    return apiPost<AuthResponse>('/auth/student/verify-otp', credentials)
  },

  async logout(): Promise<void> {
    await apiPost<null>('/auth/logout')
  },

  async getCurrentUser(): Promise<AuthResponse | null> {
    try {
      const user = await apiGet<AuthResponse['user']>('/auth/me')
      const token = localStorage.getItem('vetrie_access_token') ?? ''
      return { user, token }
    } catch {
      return null
    }
  },

  async refresh(): Promise<AuthResponse> {
    return apiPost<AuthResponse>('/auth/refresh')
  },

  async uploadAvatar(data: {
    imageBase64?: string
    data?: string
    mimeType?: string
    avatarUrl?: string
  }): Promise<{ avatarUrl: string; user?: AuthResponse['user'] }> {
    return apiPost('/auth/profile/avatar', data)
  },

  async removeAvatar(): Promise<{ avatarUrl: null; user?: AuthResponse['user'] }> {
    return apiDelete('/auth/profile/avatar')
  },
}
