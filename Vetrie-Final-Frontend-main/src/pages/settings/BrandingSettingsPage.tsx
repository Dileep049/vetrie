import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ImageUp, Save, X } from 'lucide-react'
import { Button, Card, CardContent, PageLoader } from '@/components/ui'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAppDispatch } from '@/hooks/useAppStore'
import { setPaletteColors } from '@/features/theme/store/themeSlice'
import { APP_NAME } from '@/constants/app'
import { isValidHexColor, normalizeHexColor } from '@/utils/theme'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { useBranding } from '@/features/setup/hooks/useSetupData'
import { useSchoolScope } from '@/features/setup/hooks/useSchoolScope'
import { useUpdateBranding } from '@/features/setup/hooks/useSchoolBranding'
import { setupService } from '@/features/setup/services/setupService'
import { Field, Panel, SectionErrorState, TextInput } from '@/features/setup/components/fields'
import { IMAGE_INPUT_ACCEPT, readImageFileAsDataUrl } from '@/utils/fileToDataUrl'
import type { SchoolBranding } from '@/features/setup/types'

type PaletteKey = 'primary' | 'secondary' | 'tertiary'
const PALETTE: Array<{ key: PaletteKey; label: string; hint: string; fallback: string }> = [
  { key: 'primary', label: 'Primary', hint: 'Buttons, links and highlights', fallback: '#008C95' },
  { key: 'secondary', label: 'Secondary', hint: 'Accents and badges', fallback: '#082B4C' },
  { key: 'tertiary', label: 'Tertiary', hint: 'Sidebar and deep surfaces', fallback: '#061D35' },
]

function ImageField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string
  hint: string
  value: string
  onChange: (url: string) => void
}) {
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [localPreview, setLocalPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const upload = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setUploading(true)
    setProgress(0)
    try {
      const { imageBase64 } = await readImageFileAsDataUrl(file)
      setLocalPreview(imageBase64)
      const { url } = await setupService.uploadBrandingAsset(imageBase64, setProgress)
      onChange(url)
      setLocalPreview(null)
      toast.success(`${label} uploaded`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Upload failed'
      setError(msg)
      toast.error(msg)
      setLocalPreview(null)
    } finally {
      setUploading(false)
      setProgress(0)
    }
  }

  const previewSrc = localPreview || resolveUploadUrl(value)

  return (
    <Field label={label} hint={hint}>
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]">
            {previewSrc ? (
              <img src={previewSrc} alt={label} className="h-full w-full object-contain" />
            ) : (
              <ImageUp className="h-6 w-6 text-[var(--color-muted)]" />
            )}
          </div>
          <label className="cursor-pointer">
            <input
              type="file"
              accept={IMAGE_INPUT_ACCEPT}
              className="hidden"
              onChange={(e) => {
                upload(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <span className="inline-flex h-9 items-center rounded-lg border border-[var(--color-border)] px-3 text-sm hover:border-[var(--color-primary)]">
              {uploading ? `Uploading ${progress > 0 ? `${progress}%` : '…'}` : 'Upload'}
            </span>
          </label>
          {value && (
            <Button type="button" size="icon-sm" variant="ghost" onClick={() => onChange('')} aria-label={`Remove ${label}`}>
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
        {uploading && (
          <div className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-[var(--color-border)]">
            <div
              className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-150"
              style={{ width: `${Math.max(progress, 12)}%` }}
            />
          </div>
        )}
        {error && <p role="alert" className="text-xs font-medium text-rose-600">{error}</p>}
      </div>
    </Field>
  )
}

export default function BrandingSettingsPage() {
  const { missingScope, isSuperAdmin } = useSchoolScope()
  const { user } = useAuth()
  const dispatch = useAppDispatch()
  const { data, isLoading, isError, error, refetch, isFetching } = useBranding(!!user && !missingScope)
  const update = useUpdateBranding()
  const [form, setForm] = useState<SchoolBranding | null>(null)

  useEffect(() => {
    if (data) setForm(structuredClone(data))
  }, [data])

  if (missingScope) {
    return (
      <Card>
        <CardContent className="space-y-3 p-8 text-center">
          <p className="font-semibold">Choose a school</p>
          <Button asChild>
            <Link to="/super-admin/schools">Go to Schools</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }
  if (isError) {
    return (
      <SectionErrorState
        title="Could not load school branding"
        error={error}
        isRetrying={isFetching}
        onRetry={() => void refetch()}
      />
    )
  }
  if (isLoading || !form) return <PageLoader />

  const colour = (key: PaletteKey) => form.palette[key] ?? ''
  const paletteValid = PALETTE.every(({ key }) => !colour(key) || isValidHexColor(colour(key)))
  const dirty = JSON.stringify(form) !== JSON.stringify(data)

  const save = () => {
    const palette = Object.fromEntries(PALETTE.filter(({ key }) => colour(key)).map(({ key }) => [key, colour(key)]))
    update.mutate(
      {
        appName: form.appName,
        logoUrl: form.logoUrl,
        faviconUrl: form.faviconUrl,
        campusImageUrl: form.campusImageUrl ?? '',
        palette,
      },
      {
        onSuccess: () => {
          const { primary, secondary, tertiary } = form.palette
          if (!isSuperAdmin && primary && secondary && tertiary) dispatch(setPaletteColors({ primary, secondary, tertiary }))
        },
      },
    )
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)]/90 px-5 py-4 shadow-2xs backdrop-blur-sm">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)]">Branding</h1>
        <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">How the app looks for everyone at {data?.schoolName || 'this school'}.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Panel title="Identity">
            <Field label="App name" hint={`Shown in the sidebar and browser tab. Leave empty to use "${APP_NAME}".`}>
              <TextInput value={form.appName} maxLength={60} onChange={(e) => setForm({ ...form, appName: e.target.value })} />
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              <ImageField label="Logo" hint="JPG, PNG or WebP, up to 5 MB" value={form.logoUrl} onChange={(logoUrl) => setForm({ ...form, logoUrl })} />
              <ImageField
                label="Favicon"
                hint="Small icon for browser tab, up to 5 MB"
                value={form.faviconUrl}
                onChange={(faviconUrl) => setForm({ ...form, faviconUrl })}
              />
            </div>
            <ImageField
              label="School campus background"
              hint="Shown on profile dropdown and banner headers (JPG, PNG or WebP, up to 5 MB)"
              value={form.campusImageUrl ?? ''}
              onChange={(campusImageUrl) => setForm({ ...form, campusImageUrl })}
            />
          </Panel>

          <Panel title="Colours" description="Leave a colour empty to keep the default theme.">
            <div className="grid gap-4 md:grid-cols-3">
              {PALETTE.map(({ key, label, hint, fallback }) => (
                <Field key={key} label={label} hint={hint}>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={isValidHexColor(colour(key)) ? colour(key) : fallback}
                      onChange={(e) => setForm({ ...form, palette: { ...form.palette, [key]: e.target.value.toUpperCase() } })}
                      className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-[var(--color-border)] bg-transparent"
                      aria-label={`${label} colour`}
                    />
                    <TextInput
                      value={colour(key)}
                      placeholder={fallback}
                      onChange={(e) => setForm({ ...form, palette: { ...form.palette, [key]: e.target.value } })}
                      onBlur={(e) =>
                        e.target.value &&
                        setForm({ ...form, palette: { ...form.palette, [key]: normalizeHexColor(e.target.value, colour(key)) } })
                      }
                    />
                  </div>
                </Field>
              ))}
            </div>
            {!paletteValid && <p className="text-xs text-[var(--color-danger)]">Colours must be 6-digit hex codes like #4F46E5.</p>}
          </Panel>
        </div>

        <Panel title="Preview" className="self-start">
          <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
            <div
              className="flex items-center gap-2 px-3 py-3"
              style={{ backgroundColor: isValidHexColor(colour('tertiary')) ? colour('tertiary') : '#0F172A' }}
            >
              {form.logoUrl ? (
                <img src={resolveUploadUrl(form.logoUrl)} alt="" className="h-8 w-8 rounded-lg object-contain" />
              ) : (
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
                  style={{ backgroundColor: isValidHexColor(colour('primary')) ? colour('primary') : '#4F46E5' }}
                >
                  {(form.appName || APP_NAME).charAt(0).toUpperCase()}
                </div>
              )}
              <span className="truncate font-bold text-white">{form.appName || APP_NAME}</span>
            </div>
            <div className="space-y-2 p-3">
              <div
                className="rounded-lg px-3 py-2 text-center text-xs font-medium text-white"
                style={{ backgroundColor: isValidHexColor(colour('primary')) ? colour('primary') : '#4F46E5' }}
              >
                Primary button
              </div>
              <span
                className="inline-flex rounded-full px-2 py-0.5 text-xs text-white"
                style={{ backgroundColor: isValidHexColor(colour('secondary')) ? colour('secondary') : '#0EA5E9' }}
              >
                Badge
              </span>
            </div>
          </div>
        </Panel>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={!dirty} onClick={() => data && setForm(structuredClone(data))}>
          Discard
        </Button>
        <Button disabled={!dirty || !paletteValid} isLoading={update.isPending} onClick={save}>
          <Save className="mr-2 h-4 w-4" /> Save branding
        </Button>
      </div>
    </div>
  )
}
