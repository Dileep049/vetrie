import type {
  AuthResponse,
  ChangePasswordPayload,
  LoginCredentials,
  PasswordSetupVerification,
  ProfileActivityItem,
  RichProfileResponse,
  SchoolAccessResponse,
  SchoolCodeVerification,
  SchoolPortalLookupResponse,
  StudentLoginCredentials,
  StudentOtpCredentials,
  UpdateMyProfilePayload,
} from '@/types/auth'
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/http'

export const authService = {
  async verifySchoolCode(schoolCode: string): Promise<SchoolCodeVerification> {
    const clean = encodeURIComponent(schoolCode.trim().toUpperCase())
    return apiGet<SchoolCodeVerification>(`/auth/school-code/${clean}`)
  },

  async verifySchoolAccess(credentials: { email: string; password: string }): Promise<SchoolAccessResponse> {
    return apiPost<SchoolAccessResponse>('/auth/school-access', credentials)
  },

  async getSchoolPortal(slug: string, portalToken?: string): Promise<SchoolPortalLookupResponse> {
    const clean = encodeURIComponent(slug.trim())
    return apiGet<SchoolPortalLookupResponse>(
      `/auth/school-portal/${clean}`,
      portalToken ? { token: portalToken } : undefined,
    )
  },

  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    return apiPost<AuthResponse>('/auth/login', credentials)
  },

  async studentLogin(credentials: StudentLoginCredentials): Promise<AuthResponse> {
    return apiPost<AuthResponse>('/auth/student/login', credentials)
  },

  async verifyPasswordSetupToken(token: string): Promise<PasswordSetupVerification> {
    return apiGet<PasswordSetupVerification>('/auth/setup-password/verify', { token })
  },

  async completePasswordSetup(payload: {
    token: string
    newPassword: string
    confirmPassword: string
  }): Promise<{ email: string; schoolCode: string; schoolName: string }> {
    return apiPost('/auth/setup-password', payload)
  },

  async forgotPassword(payload: {
    email: string
    schoolCode?: string
  }): Promise<{ sent: boolean; message: string; devResetUrl?: string }> {
    return apiPost('/auth/forgot-password', payload)
  },

  async requestStudentOtp(email: string): Promise<{ message: string; devOtp?: string }> {
    return apiPost('/auth/student/request-otp', { email })
  },

  async verifyStudentOtp(credentials: StudentOtpCredentials): Promise<AuthResponse> {
    return apiPost<AuthResponse>('/auth/student/verify-otp', credentials)
  },

  async changePassword(payload: ChangePasswordPayload): Promise<{ token: string; user?: AuthResponse['user'] }> {
    return apiPost<{ token: string; user?: AuthResponse['user'] }>('/auth/change-password', payload)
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
