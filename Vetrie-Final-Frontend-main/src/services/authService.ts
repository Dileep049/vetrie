import type {
  AuthResponse,
  ChangePasswordPayload,
  LoginCredentials,
  ProfileActivityItem,
  RichProfileResponse,
  StudentOtpCredentials,
  UpdateMyProfilePayload,
} from '@/types/auth'
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/http'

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

  async changePassword(payload: ChangePasswordPayload): Promise<{ token: string }> {
    return apiPost<{ token: string }>('/auth/change-password', payload)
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

  async uploadAvatar(
    data: {
      imageBase64?: string
      data?: string
      mimeType?: string
      avatarUrl?: string
    },
    onUploadProgress?: (percent: number) => void,
  ): Promise<{ avatarUrl: string; user?: AuthResponse['user'] }> {
    return apiPost('/auth/profile/avatar', data, { onUploadProgress, timeoutMs: 120_000 })
  },

  async removeAvatar(): Promise<{ avatarUrl: null; user?: AuthResponse['user'] }> {
    return apiDelete('/auth/profile/avatar')
  },

  async getRichProfile(): Promise<RichProfileResponse> {
    return apiGet<RichProfileResponse>('/auth/profile')
  },

  async updateMyProfile(payload: UpdateMyProfilePayload): Promise<RichProfileResponse> {
    return apiPatch<RichProfileResponse>('/auth/profile', payload)
  },

  async getMyActivity(): Promise<{ items: ProfileActivityItem[] }> {
    return apiGet<{ items: ProfileActivityItem[] }>('/auth/profile/activity')
  },
}
