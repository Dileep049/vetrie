import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Camera, RefreshCw, RotateCw, Trash2, Upload, ZoomIn, ZoomOut } from 'lucide-react'
import {
  compressOversizedImageToMaxSize,
  IMAGE_INPUT_ACCEPT,
  IMAGE_SIZE_ERROR,
  MAX_IMAGE_BYTES,
  readImageFileAsDataUrl,
} from '@/utils/fileToDataUrl'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'

interface ProfilePhotoCropModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentAvatarUrl: string | null
  onUpload: (
    payload: { imageBase64?: string; data?: string; mimeType?: string },
    onUploadProgress?: (percent: number) => void,
  ) => Promise<unknown>
  onRemove: () => Promise<unknown>
}

const PREVIEW_SIZE = 240
const EXPORT_SIZE = 360
const CIRCLE_PREVIEW_SIZE = 88

export function ProfilePhotoCropModal({
  open,
  onOpenChange,
  currentAvatarUrl,
  onUpload,
  onRemove,
}: ProfilePhotoCropModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const circlePreviewRef = useRef<HTMLCanvasElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)

  const [imageSrc, setImageSrc] = useState<string | null>(null)
  const [imageLoaded, setImageLoaded] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [saving, setSaving] = useState(false)
  const [compressing, setCompressing] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [fileError, setFileError] = useState<string | null>(null)
  const [oversizedFile, setOversizedFile] = useState<File | null>(null)

  useEffect(() => {
    if (!open) {
      setImageSrc(null)
      setImageLoaded(false)
      setZoom(1)
      setRotation(0)
      setOffset({ x: 0, y: 0 })
      setUploadProgress(0)
      setFileError(null)
      setOversizedFile(null)
      setCompressing(false)
      imageRef.current = null
    }
  }, [open])

  useEffect(() => {
    if (!imageSrc) {
      setImageLoaded(false)
      imageRef.current = null
      return
    }
    const img = new Image()
    img.onload = () => {
      imageRef.current = img
      setImageLoaded(true)
      setZoom(1)
      setRotation(0)
      setOffset({ x: 0, y: 0 })
    }
    img.onerror = () => {
      toast.error('Could not decode the selected image')
      setImageSrc(null)
    }
    img.src = imageSrc
  }, [imageSrc])

  useEffect(() => {
    const canvas = canvasRef.current
    const img = imageRef.current
    if (!canvas || !img || !imageLoaded) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE)
    ctx.fillStyle = '#082B4C'
    ctx.fillRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE)

    const rad = (rotation * Math.PI) / 180
    const rotated = rotation % 180 !== 0
    const naturalW = rotated ? img.naturalHeight : img.naturalWidth
    const naturalH = rotated ? img.naturalWidth : img.naturalHeight
    const baseScale = Math.max(PREVIEW_SIZE / naturalW, PREVIEW_SIZE / naturalH)
    const scale = baseScale * zoom

    ctx.save()
    ctx.translate(PREVIEW_SIZE / 2 + offset.x, PREVIEW_SIZE / 2 + offset.y)
    ctx.rotate(rad)
    ctx.drawImage(
      img,
      (-img.naturalWidth * scale) / 2,
      (-img.naturalHeight * scale) / 2,
      img.naturalWidth * scale,
      img.naturalHeight * scale,
    )
    ctx.restore()

    // Sync real-time circular preview canvas
    const circleCanvas = circlePreviewRef.current
    const cctx = circleCanvas?.getContext('2d')
    if (circleCanvas && cctx) {
      cctx.clearRect(0, 0, CIRCLE_PREVIEW_SIZE, CIRCLE_PREVIEW_SIZE)
      cctx.drawImage(
        canvas,
        14,
        14,
        PREVIEW_SIZE - 28,
        PREVIEW_SIZE - 28,
        0,
        0,
        CIRCLE_PREVIEW_SIZE,
        CIRCLE_PREVIEW_SIZE,
      )
    }
  }, [imageLoaded, zoom, rotation, offset])

  const handleResetTransform = () => {
    setZoom(1)
    setRotation(0)
    setOffset({ x: 0, y: 0 })
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setFileError(null)
    setOversizedFile(null)

    if (file.size > MAX_IMAGE_BYTES) {
      setFileError(IMAGE_SIZE_ERROR)
      setOversizedFile(file)
      toast.error(IMAGE_SIZE_ERROR)
      return
    }

    try {
      const payload = await readImageFileAsDataUrl(file)
      setImageSrc(payload.imageBase64)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not read image'
      setFileError(msg)
      toast.error(msg)
    }
  }

  const handleConfirmCompress = async () => {
    if (!oversizedFile) return
    setCompressing(true)
    try {
      const compressed = await compressOversizedImageToMaxSize(oversizedFile, MAX_IMAGE_BYTES)
      setFileError(null)
      setOversizedFile(null)
      setImageSrc(compressed.imageBase64)
      const formattedSize =
        compressed.finalBytes < 1024 * 1024
          ? `${Math.max(1, Math.round(compressed.finalBytes / 1024))} KB`
          : `${(compressed.finalBytes / (1024 * 1024)).toFixed(2)} MB`
      toast.success(`Compressed to ${formattedSize}`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : IMAGE_SIZE_ERROR
      setFileError(msg)
      toast.error(msg)
    } finally {
      setCompressing(false)
    }
  }

  const handleSaveCropped = async () => {
    const img = imageRef.current
    if (!img || !imageLoaded) {
      toast.error('Choose an image first')
      return
    }
    setFileError(null)
    setSaving(true)
    setUploadProgress(0)
    try {
      const out = document.createElement('canvas')
      out.width = EXPORT_SIZE
      out.height = EXPORT_SIZE
      const ctx = out.getContext('2d')
      if (!ctx) throw new Error('Canvas not supported')

      const ratio = EXPORT_SIZE / PREVIEW_SIZE
      const rad = (rotation * Math.PI) / 180
      const rotated = rotation % 180 !== 0
      const naturalW = rotated ? img.naturalHeight : img.naturalWidth
      const naturalH = rotated ? img.naturalWidth : img.naturalHeight
      const baseScale = Math.max(EXPORT_SIZE / naturalW, EXPORT_SIZE / naturalH)
      const scale = baseScale * zoom

      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE)
      ctx.save()
      ctx.translate(EXPORT_SIZE / 2 + offset.x * ratio, EXPORT_SIZE / 2 + offset.y * ratio)
      ctx.rotate(rad)
      ctx.drawImage(
        img,
        (-img.naturalWidth * scale) / 2,
        (-img.naturalHeight * scale) / 2,
        img.naturalWidth * scale,
        img.naturalHeight * scale,
      )
      ctx.restore()

      const dataUrl = out.toDataURL('image/jpeg', 0.9)
      const base64Data = dataUrl.split(',')[1] ?? ''
      await onUpload(
        {
          imageBase64: dataUrl,
          data: base64Data,
          mimeType: 'image/jpeg',
        },
        setUploadProgress,
      )
      toast.success('Profile photograph updated')
      onOpenChange(false)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save cropped photograph'
      setFileError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
      setUploadProgress(0)
    }
  }

  const handleRemove = async () => {
    setSaving(true)
    try {
      await onRemove()
      toast.success('Profile photograph removed')
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove photograph')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader module="admin">
          <DialogTitle>Update Profile Photograph</DialogTitle>
          <DialogDescription>
            Upload a photo, drag to adjust framing, zoom or rotate, then save.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 px-5 py-5 sm:px-6">
          <input
            ref={fileInputRef}
            type="file"
            accept={IMAGE_INPUT_ACCEPT}
            className="hidden"
            onChange={handleFileChange}
          />

          {fileError && (
            <div
              role="alert"
              className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-700"
            >
              <p className="font-semibold">{fileError}</p>
              {oversizedFile && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-200/80 pt-2">
                  <span className="text-[11px] text-rose-700/90">
                    Selected: {(oversizedFile.size / (1024 * 1024)).toFixed(2)} MB. Compress automatically to fit 5 MB?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      disabled={compressing}
                      onClick={handleConfirmCompress}
                      className="h-7 px-2.5 text-xs"
                    >
                      {compressing ? 'Compressing…' : 'Compress & Use Photo'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={compressing}
                      onClick={() => {
                        setOversizedFile(null)
                        setFileError(null)
                      }}
                      className="h-7 px-2.5 text-xs"
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col items-center gap-4">
            {imageLoaded ? (
              <div className="flex w-full flex-col items-center justify-center gap-4 sm:flex-row sm:items-center">
                <div className="relative overflow-hidden rounded-2xl border-2 border-[var(--color-primary-border)] bg-[var(--color-secondary)] shadow-inner">
                  <canvas
                    ref={canvasRef}
                    width={PREVIEW_SIZE}
                    height={PREVIEW_SIZE}
                    className="block cursor-grab touch-none active:cursor-grabbing"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId)
                      dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y }
                    }}
                    onPointerMove={(e) => {
                      const start = dragStartRef.current
                      if (!start) return
                      setOffset({
                        x: Math.max(-140, Math.min(140, start.ox + (e.clientX - start.x))),
                        y: Math.max(-140, Math.min(140, start.oy + (e.clientY - start.y))),
                      })
                    }}
                    onPointerUp={() => {
                      dragStartRef.current = null
                    }}
                  />
                  {/* Circular avatar framing guide overlay */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  >
                    <div className="h-[212px] w-[212px] rounded-full border-2 border-dashed border-white/85 shadow-[0_0_0_999px_rgba(8,43,76,0.45)]" />
                  </div>
                </div>

                {/* Live Circular Avatar Preview */}
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-4 py-3.5">
                  <div
                    className="rounded-full p-[2.5px] shadow-md"
                    style={{
                      background:
                        'linear-gradient(135deg, var(--color-secondary), var(--color-primary), var(--color-accent))',
                    }}
                  >
                    <canvas
                      ref={circlePreviewRef}
                      width={CIRCLE_PREVIEW_SIZE}
                      height={CIRCLE_PREVIEW_SIZE}
                      aria-label="Circular profile preview"
                      className="block h-[88px] w-[88px] rounded-full border-2 border-white bg-[var(--color-card)]"
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--color-muted)]">
                    Live Preview
                  </span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-52 w-full cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-[var(--color-primary-border)] bg-[var(--color-surface-subtle)] px-6 text-center transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-soft)]"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[image:var(--color-brand-gradient)] text-white shadow-md">
                  <Upload className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-[var(--color-foreground)]">
                  Click to select a profile photo
                </span>
                <span className="text-xs text-[var(--color-muted)]">
                  Supports JPG, JPEG, PNG, or WebP up to 5 MB
                </span>
              </button>
            )}

            {imageLoaded && (
              <div className="w-full space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5">
                <div className="flex items-center gap-3">
                  <ZoomOut className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                  <input
                    type="range"
                    aria-label="Zoom profile photo"
                    min={1}
                    max={3}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-[var(--color-primary)]"
                  />
                  <ZoomIn className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--color-muted)]">
                    Drag inside circle ({zoom.toFixed(1)}x)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleResetTransform}
                    >
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                      Reset
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                    >
                      <RotateCw className="mr-1.5 h-3.5 w-3.5" />
                      Rotate
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Camera className="mr-1.5 h-3.5 w-3.5" />
                      Change
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {saving && (
              <div className="w-full space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-border)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-150"
                    style={{ width: `${Math.max(uploadProgress, 12)}%` }}
                  />
                </div>
                <p className="text-right text-xs text-[var(--color-muted)]">
                  Uploading {uploadProgress > 0 ? `${uploadProgress}%` : '…'}
                </p>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="flex-wrap justify-between gap-2">
          <div>
            {currentAvatarUrl && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={saving}
                onClick={handleRemove}
                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 className="mr-1.5 h-4 w-4" />
                Remove Photo
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={saving || !imageLoaded} onClick={handleSaveCropped}>
              {saving ? 'Saving…' : 'Save Cropped Photo'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
