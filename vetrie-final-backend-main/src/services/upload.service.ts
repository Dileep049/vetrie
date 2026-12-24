import { mkdir, unlink, writeFile } from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { env } from '../config/env.js'
import { AppError } from '../utils/response.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const UPLOADS_ROOT = env.UPLOADS_DIR?.trim()
  ? path.resolve(env.UPLOADS_DIR.trim())
  : path.join(__dirname, '../../uploads')

/**
 * Mirrors non-sensitive uploads to configured object storage webhook when present
 * while always preserving persistent local/disk storage for backward compatibility.
 */
async function mirrorToObjectStorage(
  relativeKey: string,
  buffer: Buffer,
  isProtectedResource: boolean,
): Promise<string | null> {
  const webhook = env.OBJECT_STORAGE_UPLOAD_WEBHOOK?.trim()
  if (!webhook || isProtectedResource) return null
  try {
    const res = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: relativeKey, dataBase64: buffer.toString('base64') }),
    })
    if (res.ok && env.OBJECT_STORAGE_PUBLIC_URL?.trim()) {
      const base = env.OBJECT_STORAGE_PUBLIC_URL.trim().replace(/\/$/, '')
      return `${base}/${relativeKey.replace(/^\/+/, '')}`
    }
  } catch {
    // Keep persistent disk file if object storage webhook fails
  }
  return null
}

export { mirrorToObjectStorage }

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
export const IMAGE_SIZE_ERROR = 'Image size should be 5 MB or less.'

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
const ALLOWED_DOCUMENT_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'])

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
}

const STUDENT_DOCUMENT_KEYS = new Set([
  'photograph',
  'transferCertificate',
  'identityProof',
  'addressProof',
  'birthCertificate',
  'academicRecords',
])

function normalizeMime(mime: string): string {
  const lower = mime.trim().toLowerCase()
  return lower === 'image/jpg' ? 'image/jpeg' : lower
}

function parseDataUrl(input: string): { mime: string; buffer: Buffer } | null {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(input.trim())
  if (!match) return null
  return {
    mime: normalizeMime(match[1]),
    buffer: Buffer.from(match[2], 'base64'),
  }
}

function extractUploadedFile(
  body: Record<string, unknown>,
  allowedMimes: Set<string>,
  invalidTypeMessage: string,
): { mime: string; buffer: Buffer; ext: string } {
  const raw = String(body.imageBase64 || body.data || body.fileBase64 || '').trim()
  if (!raw) throw new AppError(400, 'File data is required')

  let mime = normalizeMime(String(body.mimeType || ''))
  let buffer: Buffer

  const parsed = parseDataUrl(raw)
  if (parsed) {
    mime = parsed.mime
    buffer = parsed.buffer
  } else {
    buffer = Buffer.from(raw, 'base64')
  }

  if (!mime || !allowedMimes.has(mime)) {
    throw new AppError(400, invalidTypeMessage)
  }

  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new AppError(400, IMAGE_SIZE_ERROR)
  }

  return {
    mime,
    buffer,
    ext: EXT_BY_MIME[mime] || '.jpg',
  }
}

export const uploadService = {
  async saveStudentPhoto(req: AuthRequest, body: Record<string, unknown>) {
    const schoolId = req.user?.schoolId
    if (!schoolId) throw new AppError(400, 'School context is required')

    const { buffer, ext } = extractUploadedFile(
      body,
      ALLOWED_IMAGE_MIME,
      'Unsupported image type. Use JPG, JPEG, PNG, or WebP.',
    )

    const dir = path.join(UPLOADS_ROOT, 'students', String(schoolId))
    await mkdir(dir, { recursive: true })

    const filename = `${uuidv4().slice(0, 12)}${ext}`
    await writeFile(path.join(dir, filename), buffer)

    return { url: `${env.API_PREFIX}/uploads/students/${schoolId}/${filename}` }
  },

  async saveStudentDocument(req: AuthRequest, body: Record<string, unknown>) {
    const schoolId = req.user?.schoolId
    if (!schoolId) throw new AppError(400, 'School context is required')

    const documentType = String(body.documentType || '').trim()
    if (!STUDENT_DOCUMENT_KEYS.has(documentType)) {
      throw new AppError(400, 'Invalid document type')
    }

    const allowed = documentType === 'photograph' ? ALLOWED_IMAGE_MIME : ALLOWED_DOCUMENT_MIME
    const typeError =
      documentType === 'photograph'
        ? 'Unsupported image type. Use JPG, JPEG, PNG, or WebP.'
        : 'Unsupported file type. Use JPG, JPEG, PNG, WebP, or PDF.'

    const { buffer, ext } = extractUploadedFile(body, allowed, typeError)

    const dir = path.join(UPLOADS_ROOT, 'student-documents', String(schoolId))
    await mkdir(dir, { recursive: true })

    const filename = `${documentType}-${uuidv4().slice(0, 12)}${ext}`
    await writeFile(path.join(dir, filename), buffer)

    return {
      url: `${env.API_PREFIX}/uploads/student-documents/${schoolId}/${filename}`,
      documentType,
    }
  },

  async saveBrandingAsset(schoolId: string, body: Record<string, unknown>) {
    const { buffer, ext } = extractUploadedFile(
      body,
      ALLOWED_IMAGE_MIME,
      'Unsupported image type. Use JPG, JPEG, PNG, or WebP.',
    )

    const dir = path.join(UPLOADS_ROOT, 'branding', schoolId)
    await mkdir(dir, { recursive: true })
    const filename = `brand-${uuidv4().slice(0, 12)}${ext}`
    await writeFile(path.join(dir, filename), buffer)
    return { url: `${env.API_PREFIX}/uploads/branding/${schoolId}/${filename}` }
  },

  async saveHealthAttachment(req: AuthRequest, body: Record<string, unknown>) {
    const schoolId = req.user?.schoolId
    if (!schoolId) throw new AppError(400, 'School context is required')

    const { buffer, ext } = extractUploadedFile(
      body,
      ALLOWED_DOCUMENT_MIME,
      'Unsupported file type. Use JPG, JPEG, PNG, WebP, or PDF.',
    )

    const dir = path.join(UPLOADS_ROOT, 'health-attachments', String(schoolId))
    await mkdir(dir, { recursive: true })

    const filename = `health-${uuidv4().slice(0, 12)}${ext}`
    await writeFile(path.join(dir, filename), buffer)

    return { url: `${env.API_PREFIX}/uploads/health-attachments/${schoolId}/${filename}` }
  },

  async saveAdmissionDocument(
    schoolId: string,
    admissionId: string,
    documentKey: string,
    body: Record<string, unknown>,
  ) {
    if (!schoolId) throw new AppError(400, 'School context is required')
    const safeDocKey = documentKey.replace(/[^a-zA-Z0-9_-]+/g, '_')
    if (!safeDocKey) throw new AppError(400, 'Document type key is required')

    const { mime, buffer, ext } = extractUploadedFile(
      body,
      ALLOWED_DOCUMENT_MIME,
      'Unsupported file type. Use JPG, JPEG, PNG, WebP, or PDF.',
    )

    const dir = path.join(UPLOADS_ROOT, 'admission-documents', String(schoolId), String(admissionId))
    await mkdir(dir, { recursive: true })

    const filename = `${safeDocKey}-${uuidv4().slice(0, 12)}${ext}`
    await writeFile(path.join(dir, filename), buffer)

    return {
      url: `${env.API_PREFIX}/uploads/admission-documents/${schoolId}/${admissionId}/${filename}`,
      relativePath: path.join('admission-documents', String(schoolId), String(admissionId), filename),
      mimeType: mime,
      sizeBytes: buffer.length,
    }
  },

  async saveUserAvatar(req: AuthRequest, body: Record<string, unknown>) {
    const userId = req.user?.sub
    if (!userId) throw new AppError(401, 'Authentication required')

    const explicitUrl = typeof body.avatarUrl === 'string' ? body.avatarUrl.trim() : ''
    const hasPayload = Boolean(
      String(body.imageBase64 || body.data || (explicitUrl.startsWith('data:') ? explicitUrl : '')).trim(),
    )

    if (!hasPayload) {
      if (
        explicitUrl &&
        (explicitUrl.startsWith(`${env.API_PREFIX}/uploads/`) ||
          explicitUrl.startsWith('/uploads/') ||
          /^https?:\/\//i.test(explicitUrl))
      ) {
        return { url: explicitUrl }
      }
      throw new AppError(400, 'Image data or valid avatar URL is required')
    }

    const normalizedBody = explicitUrl.startsWith('data:') ? { ...body, imageBase64: explicitUrl } : body
    const { buffer, ext } = extractUploadedFile(
      normalizedBody,
      ALLOWED_IMAGE_MIME,
      'Unsupported image type. Use JPG, JPEG, PNG, or WebP.',
    )

    const dir = path.join(UPLOADS_ROOT, 'avatars', String(userId))
    await mkdir(dir, { recursive: true })

    const filename = `avatar-${uuidv4().slice(0, 12)}${ext}`
    await writeFile(path.join(dir, filename), buffer)

    return { url: `${env.API_PREFIX}/uploads/avatars/${userId}/${filename}` }
  },

  async removeUploadFileByUrl(url?: string | null) {
    if (!url || typeof url !== 'string') return
    const prefixes = [`${env.API_PREFIX}/uploads/`, '/uploads/']
    const prefix = prefixes.find((p) => url.startsWith(p))
    if (!prefix) return
    const relPath = url.slice(prefix.length).replace(/^\/+/, '')
    if (!relPath || relPath.includes('..')) return

    const resolved = path.resolve(UPLOADS_ROOT, relPath)
    const rootResolved = path.resolve(UPLOADS_ROOT)
    if (!resolved.startsWith(rootResolved + path.sep)) return

    try {
      await unlink(resolved)
    } catch {
      // Ignore already-deleted or missing files
    }
  },
}
