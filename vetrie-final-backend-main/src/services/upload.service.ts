import { mkdir, unlink, writeFile } from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { env } from '../config/env.js'
import { AppError } from '../utils/response.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const UPLOADS_ROOT = path.join(__dirname, '../../uploads')

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
const MAX_BYTES = 5 * 1024 * 1024

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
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

function parseDataUrl(input: string): { mime: string; buffer: Buffer } | null {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(input.trim())
  if (!match) return null
  const mime = match[1].toLowerCase()
  if (!ALLOWED_MIME.has(mime)) return null
  const buffer = Buffer.from(match[2], 'base64')
  return { mime, buffer }
}

export const uploadService = {
  async saveStudentPhoto(req: AuthRequest, body: Record<string, unknown>) {
    const schoolId = req.user?.schoolId
    if (!schoolId) throw new AppError(400, 'School context is required')

    const raw = String(body.imageBase64 || body.data || '').trim()
    if (!raw) throw new AppError(400, 'Image data is required')

    let mime = String(body.mimeType || '').toLowerCase()
    let buffer: Buffer

    const parsed = parseDataUrl(raw)
    if (parsed) {
      mime = parsed.mime
      buffer = parsed.buffer
    } else {
      buffer = Buffer.from(raw, 'base64')
      if (!mime || !ALLOWED_MIME.has(mime)) {
        throw new AppError(400, 'Unsupported image type. Use JPEG, PNG, WebP, or GIF.')
      }
    }

    if (buffer.length > MAX_BYTES) {
      throw new AppError(400, 'Image must be 2 MB or smaller')
    }

    const ext = EXT_BY_MIME[mime] || '.jpg'
    const dir = path.join(UPLOADS_ROOT, 'students', String(schoolId))
    await mkdir(dir, { recursive: true })

    const filename = `${uuidv4().slice(0, 12)}${ext}`
    await writeFile(path.join(dir, filename), buffer)

    const url = `${env.API_PREFIX}/uploads/students/${schoolId}/${filename}`
    return { url }
  },

  async saveStudentDocument(req: AuthRequest, body: Record<string, unknown>) {
    const schoolId = req.user?.schoolId
    if (!schoolId) throw new AppError(400, 'School context is required')

    const documentType = String(body.documentType || '').trim()
    if (!STUDENT_DOCUMENT_KEYS.has(documentType)) {
      throw new AppError(400, 'Invalid document type')
    }

    const raw = String(body.imageBase64 || body.data || body.fileBase64 || '').trim()
    if (!raw) throw new AppError(400, 'File data is required')

    let mime = String(body.mimeType || '').toLowerCase()
    let buffer: Buffer

    const parsed = parseDataUrl(raw)
    if (parsed) {
      mime = parsed.mime
      buffer = parsed.buffer
    } else {
      buffer = Buffer.from(raw, 'base64')
      if (!mime || !ALLOWED_MIME.has(mime)) {
        throw new AppError(400, 'Unsupported file type. Use JPEG, PNG, WebP, GIF, or PDF.')
      }
    }

    if (!ALLOWED_MIME.has(mime)) {
      throw new AppError(400, 'Unsupported file type. Use JPEG, PNG, WebP, GIF, or PDF.')
    }

    if (buffer.length > MAX_BYTES) {
      throw new AppError(400, 'File must be 5 MB or smaller')
    }

    const ext = EXT_BY_MIME[mime] || '.bin'
    const dir = path.join(UPLOADS_ROOT, 'student-documents', String(schoolId))
    await mkdir(dir, { recursive: true })

    const filename = `${documentType}-${uuidv4().slice(0, 12)}${ext}`
    await writeFile(path.join(dir, filename), buffer)

    const url = `${env.API_PREFIX}/uploads/student-documents/${schoolId}/${filename}`
    return { url, documentType }
  },

  async saveBrandingAsset(schoolId: string, body: Record<string, unknown>) {
    const raw = String(body.imageBase64 || body.data || '').trim()
    if (!raw) throw new AppError(400, 'Image data is required')
    const parsed = parseDataUrl(raw)
    if (!parsed || parsed.mime === 'application/pdf') {
      throw new AppError(400, 'Unsupported image type. Use JPEG, PNG, WebP, or GIF.')
    }
    if (parsed.buffer.length > 2 * 1024 * 1024) throw new AppError(400, 'Image must be 2 MB or smaller')
    const dir = path.join(UPLOADS_ROOT, 'branding', schoolId)
    await mkdir(dir, { recursive: true })
    const filename = `brand-${uuidv4().slice(0, 12)}${EXT_BY_MIME[parsed.mime] || '.png'}`
    await writeFile(path.join(dir, filename), parsed.buffer)
    return { url: `${env.API_PREFIX}/uploads/branding/${schoolId}/${filename}` }
  },

  async saveHealthAttachment(req: AuthRequest, body: Record<string, unknown>) {
    const schoolId = req.user?.schoolId
    if (!schoolId) throw new AppError(400, 'School context is required')

    const raw = String(body.imageBase64 || body.data || body.fileBase64 || '').trim()
    if (!raw) throw new AppError(400, 'File data is required')

    let mime = String(body.mimeType || '').toLowerCase()
    let buffer: Buffer

    const parsed = parseDataUrl(raw)
    if (parsed) {
      mime = parsed.mime
      buffer = parsed.buffer
    } else {
      buffer = Buffer.from(raw, 'base64')
      if (!mime || !ALLOWED_MIME.has(mime)) {
        throw new AppError(400, 'Unsupported file type. Use JPEG, PNG, WebP, GIF, or PDF.')
      }
    }

    if (!ALLOWED_MIME.has(mime)) {
      throw new AppError(400, 'Unsupported file type. Use JPEG, PNG, WebP, GIF, or PDF.')
    }

    if (buffer.length > MAX_BYTES) {
      throw new AppError(400, 'File must be 5 MB or smaller')
    }

    const ext = EXT_BY_MIME[mime] || '.bin'
    const dir = path.join(UPLOADS_ROOT, 'health-attachments', String(schoolId))
    await mkdir(dir, { recursive: true })

    const filename = `health-${uuidv4().slice(0, 12)}${ext}`
    await writeFile(path.join(dir, filename), buffer)

    const url = `${env.API_PREFIX}/uploads/health-attachments/${schoolId}/${filename}`
    return { url }
  },

  async saveUserAvatar(req: AuthRequest, body: Record<string, unknown>) {
    const userId = req.user?.sub
    if (!userId) throw new AppError(401, 'Authentication required')

    const explicitUrl = typeof body.avatarUrl === 'string' ? body.avatarUrl.trim() : ''
    const raw = String(
      body.imageBase64 || body.data || (explicitUrl.startsWith('data:') ? explicitUrl : ''),
    ).trim()

    if (!raw) {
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

    let mime = String(body.mimeType || '').toLowerCase()
    let buffer: Buffer

    const parsed = parseDataUrl(raw)
    if (parsed) {
      mime = parsed.mime
      buffer = parsed.buffer
    } else {
      buffer = Buffer.from(raw, 'base64')
    }

    if (!mime || !ALLOWED_IMAGE_MIME.has(mime)) {
      throw new AppError(400, 'Unsupported image type. Use JPEG, PNG, WebP, or GIF.')
    }

    if (buffer.length > MAX_BYTES) {
      throw new AppError(400, 'Image must be 5 MB or smaller')
    }

    const ext = EXT_BY_MIME[mime] || '.jpg'
    const dir = path.join(UPLOADS_ROOT, 'avatars', String(userId))
    await mkdir(dir, { recursive: true })

    const filename = `avatar-${uuidv4().slice(0, 12)}${ext}`
    await writeFile(path.join(dir, filename), buffer)

    const url = `${env.API_PREFIX}/uploads/avatars/${userId}/${filename}`
    return { url }
  },

  async removeUploadFileByUrl(url?: string | null) {
    if (!url || typeof url !== 'string') return
    const trimmed = url.trim()
    const prefixes = [`${env.API_PREFIX}/uploads/`, '/uploads/']
    const matchedPrefix = prefixes.find((p) => trimmed.startsWith(p))
    if (!matchedPrefix) return

    const relPath = trimmed.slice(matchedPrefix.length).split('?')[0]
    if (!relPath) return
    const resolved = path.resolve(UPLOADS_ROOT, relPath)
    const rootResolved = path.resolve(UPLOADS_ROOT)
    if (!resolved.startsWith(`${rootResolved}${path.sep}`)) return

    try {
      await unlink(resolved)
    } catch {
      // Ignore missing files on disk
    }
  },
}
