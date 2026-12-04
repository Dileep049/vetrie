import { API_BASE_URL } from '@/constants/app'

/** Resolve API-relative upload paths (e.g. /api/uploads/...) to a full URL for img src. */
export function resolveUploadUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== 'string') return undefined
  const trimmed = url.trim()
  if (!trimmed) return undefined
  if (/^(https?:\/\/|data:image\/|blob:)/i.test(trimmed)) return trimmed
  if (/\s/.test(trimmed)) return undefined

  if (trimmed.startsWith('/') || trimmed.startsWith('uploads/')) {
    const origin = API_BASE_URL.replace(/\/api\/?$/, '')
    const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
    return `${origin}${normalizedPath}`
  }

  return undefined
}
