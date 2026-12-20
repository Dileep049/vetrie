export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const IMAGE_SIZE_ERROR = 'Image size should be 5 MB or less.'
export const IMAGE_TYPE_ERROR = 'Please select a JPG, JPEG, PNG, or WebP image.'
export const IMAGE_INPUT_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i

function inferImageMime(file: File): string | null {
  const mime = file.type.trim().toLowerCase()
  if (ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    return mime === 'image/jpg' ? 'image/jpeg' : mime
  }
  const name = file.name || ''
  if (ALLOWED_IMAGE_EXT.test(name)) {
    if (/\.png$/i.test(name)) return 'image/png'
    if (/\.webp$/i.test(name)) return 'image/webp'
    return 'image/jpeg'
  }
  return null
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Could not read file.'))
        return
      }
      resolve(reader.result)
    }
    reader.onerror = () => reject(new Error('Could not read file.'))
    reader.readAsDataURL(file)
  })
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',')
  const raw = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl
  return Math.floor((raw.length * 3) / 4)
}

export function validateImageFile(file: File): string {
  const normalizedMime = inferImageMime(file)
  if (!normalizedMime) {
    throw new Error(IMAGE_TYPE_ERROR)
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(IMAGE_SIZE_ERROR)
  }
  return normalizedMime
}

export interface ImageUploadPayload {
  imageBase64: string
  mimeType: string
  originalBytes: number
  finalBytes: number
  wasCompressed: boolean
}

export async function readImageFileAsDataUrl(
  file: File,
  options: { maxDimension?: number; quality?: number } = {},
): Promise<ImageUploadPayload> {
  const mimeType = validateImageFile(file)
  const originalDataUrl = await readAsDataUrl(file)

  const maxDimension = options.maxDimension ?? 1920
  const quality = options.quality ?? 0.86

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not decode image.'))
      el.src = originalDataUrl
    })

    const w = img.naturalWidth || img.width
    const h = img.naturalHeight || img.height
    const needsResize = w > maxDimension || h > maxDimension
    const needsSizeCompress = file.size > 220 * 1024

    if ((needsResize || needsSizeCompress) && w > 0 && h > 0) {
      const scale = needsResize ? Math.min(maxDimension / w, maxDimension / h) : 1
      const targetW = Math.max(1, Math.round(w * scale))
      const targetH = Math.max(1, Math.round(h * scale))

      const canvas = document.createElement('canvas')
      canvas.width = targetW
      canvas.height = targetH
      const ctx = canvas.getContext('2d')

      if (ctx) {
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, targetW, targetH)

        // Use WebP when compressing PNGs (preserves transparency cleanly), otherwise preserve JPEG/WebP
        const outputMime = mimeType === 'image/png' ? 'image/webp' : mimeType
        const compressedUrl = canvas.toDataURL(outputMime, quality)
        const compressedBytes = estimateBase64Bytes(compressedUrl)

        if (compressedUrl.startsWith(`data:${outputMime}`) && compressedBytes < file.size) {
          return {
            imageBase64: compressedUrl,
            mimeType: outputMime,
            originalBytes: file.size,
            finalBytes: compressedBytes,
            wasCompressed: true,
          }
        }
      }
    }
  } catch {
    // Fall back to validated original image if canvas compression is unavailable
  }

  return {
    imageBase64: originalDataUrl,
    mimeType,
    originalBytes: file.size,
    finalBytes: file.size,
    wasCompressed: false,
  }
}

export async function compressOversizedImageToMaxSize(
  file: File,
  maxBytes: number = MAX_IMAGE_BYTES,
): Promise<ImageUploadPayload> {
  const mimeType = inferImageMime(file)
  if (!mimeType) {
    throw new Error(IMAGE_TYPE_ERROR)
  }
  const originalDataUrl = await readAsDataUrl(file)
  if (file.size <= maxBytes) {
    return {
      imageBase64: originalDataUrl,
      mimeType,
      originalBytes: file.size,
      finalBytes: file.size,
      wasCompressed: false,
    }
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Could not decode image.'))
    el.src = originalDataUrl
  })

  const w = img.naturalWidth || img.width
  const h = img.naturalHeight || img.height
  if (w <= 0 || h <= 0) {
    throw new Error(IMAGE_SIZE_ERROR)
  }

  const outputMime = mimeType === 'image/png' ? 'image/webp' : mimeType
  const steps: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1920, quality: 0.86 },
    { maxDim: 1600, quality: 0.80 },
    { maxDim: 1400, quality: 0.74 },
    { maxDim: 1200, quality: 0.66 },
    { maxDim: 960, quality: 0.58 },
    { maxDim: 720, quality: 0.50 },
  ]

  for (const step of steps) {
    const scale = Math.min(1, step.maxDim / Math.max(w, h))
    const targetW = Math.max(1, Math.round(w * scale))
    const targetH = Math.max(1, Math.round(h * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) break

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const candidateUrl = canvas.toDataURL(outputMime, step.quality)
    const candidateBytes = estimateBase64Bytes(candidateUrl)
    if (candidateUrl.startsWith(`data:${outputMime}`) && candidateBytes <= maxBytes) {
      return {
        imageBase64: candidateUrl,
        mimeType: outputMime,
        originalBytes: file.size,
        finalBytes: candidateBytes,
        wasCompressed: true,
      }
    }
  }

  throw new Error(IMAGE_SIZE_ERROR)
}

export async function readDocumentOrImageAsDataUrl(file: File): Promise<{
  imageBase64: string
  mimeType: string
  isImage: boolean
}> {
  const mime = file.type.trim().toLowerCase()
  const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(file.name || '')
  if (isPdf) {
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(IMAGE_SIZE_ERROR)
    }
    return {
      imageBase64: await readAsDataUrl(file),
      mimeType: 'application/pdf',
      isImage: false,
    }
  }

  const imagePayload = await readImageFileAsDataUrl(file)
  return {
    imageBase64: imagePayload.imageBase64,
    mimeType: imagePayload.mimeType,
    isImage: true,
  }
}
