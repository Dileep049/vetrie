import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Camera, RotateCw, Trash2, Upload, ZoomIn, ZoomOut } from 'lucide-react'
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
  onUpload: (payload: { imageBase64?: string; data?: string; mimeType?: string }) => Promise<unknown>
  onRemove: () => Promise<unknown>
}

const PREVIEW_SIZE = 240
const EXPORT_SIZE = 360

export function ProfilePhotoCropModal({
  open,
  onOpenChange,
  currentAvatarUrl,
  onUpload,
  onRemove,
}: ProfilePhotoCropModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)

  const [imageSrc, setImageSrc] = useState<string | null>(null)
  const [imageLoaded, setImageLoaded] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) {
      setImageSrc(null)
      setImageLoaded(false)
      setZoom(1)
      setRotation(0)
      setOffset({ x: 0, y: 0 })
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
  }, [imageLoaded, zoom, rotation, offset])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.type)) {
      toast.error('Please select a JPG, PNG, WebP, or GIF image')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size should be 5 MB or less')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageSrc(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleSaveCropped = async () => {
    const img = imageRef.current
    if (!img || !imageLoaded) {
      toast.error('Choose an image first')
      return
    }
    setSaving(true)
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
      await onUpload({
        imageBase64: dataUrl,
        data: base64Data,
        mimeType: 'image/jpeg',
      })
      toast.success('Profile photograph updated')
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save cropped photograph')
    } finally {
      setSaving(false)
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

        <div className="space-y-4 px-6 py-5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={handleFileChange}
          />

          <div className="flex flex-col items-center gap-4">
            {imageLoaded ? (
              <div className="relative overflow-hidden rounded-2xl border-2 border-[#00A8B5]/45 bg-[#082B4C] shadow-inner">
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
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-52 w-full flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-[#B7D5E8] bg-[#F5FAFD] px-6 text-center transition-colors hover:border-[#008C95] hover:bg-[#EAF6FB]"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#082B4C] to-[#008C95] text-white shadow-md">
                  <Upload className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-[#0B1F3A]">Click to select a profile photo</span>
                <span className="text-xs text-[#52677D]">Supports JPG, PNG, WebP or GIF up to 5 MB</span>
              </button>
            )}

            {imageLoaded && (
              <div className="w-full space-y-3 rounded-xl border border-[#DCEAF4] bg-[#F6FAFD] p-3.5">
                <div className="flex items-center gap-3">
                  <ZoomOut className="h-4 w-4 shrink-0 text-[#52677D]" />
                  <input
                    type="range"
                    aria-label="Zoom profile photo"
                    min={1}
                    max={3}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-[#008C95]"
                  />
                  <ZoomIn className="h-4 w-4 shrink-0 text-[#008C95]" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#52677D]">
                    Drag inside the circle to align your face ({zoom.toFixed(1)}x)
                  </span>
                  <div className="flex items-center gap-2">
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
                      Choose Another
                    </Button>
                  </div>
                </div>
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
