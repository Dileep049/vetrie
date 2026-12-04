import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Copy, ExternalLink, KeyRound, RefreshCw } from 'lucide-react'
import { API_BASE_URL } from '@/constants/app'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { schoolService, type EmbedSettings } from '@/features/school/services/schoolService'
import {
  Button,
  Card,
  CardContent,
  Input,
  Switch,
  Textarea,
} from '@/components/ui'

function appOrigin(): string {
  return window.location.origin
}

function apiOriginForScript(): string {
  return API_BASE_URL.replace(/\/$/, '')
}

export function WebsiteCareersEmbedPanel() {
  const scope = useTenantScope()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState<EmbedSettings | null>(null)
  const [originsText, setOriginsText] = useState('')
  const [welcomeText, setWelcomeText] = useState('')
  const [primaryColor, setPrimaryColor] = useState('#0D6B68')

  const load = async () => {
    setLoading(true)
    try {
      const data = await schoolService.getEmbedSettings(scope.tenantId, scope.schoolId)
      setSettings(data)
      setOriginsText((data.embedAllowedOrigins ?? []).join('\n'))
      setWelcomeText(data.embedTheme?.welcomeText ?? '')
      setPrimaryColor(data.embedTheme?.primaryColor ?? '#0D6B68')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load embed settings')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope.tenantId, scope.schoolId])

  const key = settings?.embedPublicKey
  const hostedUrl = useMemo(() => {
    if (!key) return ''
    return `${appOrigin()}/embed/careers?key=${encodeURIComponent(key)}`
  }, [key])

  const scriptSnippet = useMemo(() => {
    if (!key) return ''
    return `<div id="vetrie-careers"></div>
<script
  src="${appOrigin()}/embed/careers.js"
  data-key="${key}"
  data-target="#vetrie-careers"
  data-api="${apiOriginForScript()}"
  async></script>`
  }, [key])

  const iframeSnippet = useMemo(() => {
    if (!hostedUrl) return ''
    return `<iframe
  src="${hostedUrl}"
  style="width:100%;min-height:640px;border:0"
  title="Careers"
  loading="lazy"></iframe>`
  }, [hostedUrl])

  const copy = async (label: string, text: string) => {
    if (!text) {
      toast.error('Generate an embed key first')
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${label} copied`)
    } catch {
      toast.error('Could not copy to clipboard')
    }
  }

  const save = async (patch?: Partial<{ embedEnabled: boolean }>) => {
    setSaving(true)
    try {
      const origins = originsText
        .split(/\n|,/)
        .map((o) => o.trim())
        .filter(Boolean)
      const data = await schoolService.updateEmbedSettings(
        {
          embedEnabled: patch?.embedEnabled ?? settings?.embedEnabled ?? false,
          embedAllowedOrigins: origins,
          embedTheme: {
            primaryColor,
            welcomeText: welcomeText.trim() || undefined,
          },
        },
        scope.tenantId,
        scope.schoolId,
      )
      setSettings(data)
      toast.success('Embed settings saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const regenerate = async () => {
    setSaving(true)
    try {
      const data = await schoolService.regenerateEmbedKey(scope.tenantId, scope.schoolId)
      setSettings(data)
      toast.success('Embed key regenerated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Regenerate failed')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-[var(--color-muted)]">
          Loading website careers settings…
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardContent className="space-y-5 py-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-[var(--color-text)]">Website Careers</h3>
            <p className="text-sm text-[var(--color-muted)] mt-1 max-w-2xl">
              Embed open jobs on your school website. Only roles posted with channel Website or Both appear here.
              Applications land on the Hiring Pipeline as website candidates.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium">Enabled</span>
            <Switch
              id="careers-embed-enabled"
              checked={Boolean(settings?.embedEnabled)}
              onCheckedChange={(checked) => {
                setSettings((s) => (s ? { ...s, embedEnabled: checked } : s))
                void save({ embedEnabled: checked })
              }}
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">Allowed origins (one per line)</label>
            <Textarea
              rows={4}
              placeholder={'https://www.yourschool.edu\nhttps://careers.yourschool.edu'}
              value={originsText}
              onChange={(e) => setOriginsText(e.target.value)}
            />
            <p className="text-xs text-[var(--color-muted)]">
              Required for script/iframe embeds from other domains. Same key as Student Enquiry.
            </p>
          </div>
          <div className="space-y-3">
            <div className="space-y-2">
              <label className="text-sm font-medium">Welcome text</label>
              <Input
                value={welcomeText}
                onChange={(e) => setWelcomeText(e.target.value)}
                placeholder="Join our team"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Primary color</label>
              <div className="flex gap-2">
                <Input
                  type="color"
                  className="w-14 p-1 h-10"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                />
                <Input value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void save()} disabled={saving}>
            Save settings
          </Button>
          <Button type="button" variant="outline" onClick={() => void regenerate()} disabled={saving}>
            <RefreshCw className="size-4 mr-1.5" />
            Regenerate key
          </Button>
          {hostedUrl ? (
            <Button type="button" variant="outline" asChild>
              <a href={hostedUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4 mr-1.5" />
                Preview careers
              </a>
            </Button>
          ) : null}
        </div>

        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          After regenerating the key, re-copy the script / iframe / link below — old snippets stop working.
          Regenerating also updates the Student Enquiry embed key.
        </p>

        <div className="rounded-lg border border-[var(--color-border)] p-3 space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            <KeyRound className="size-4" />
            Embed public key
          </div>
          <code className="block text-xs break-all bg-slate-100 rounded px-2 py-1.5">
            {key || 'Not generated — enable embed or regenerate key'}
          </code>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <SnippetBlock
            title="Script snippet"
            value={scriptSnippet}
            onCopy={() => void copy('Script snippet', scriptSnippet)}
          />
          <SnippetBlock
            title="Iframe embed"
            value={iframeSnippet}
            onCopy={() => void copy('Iframe embed', iframeSnippet)}
          />
          <SnippetBlock
            title="Hosted careers link"
            value={hostedUrl}
            onCopy={() => void copy('Hosted link', hostedUrl)}
          />
        </div>
      </CardContent>
    </Card>
  )
}

function SnippetBlock({
  title,
  value,
  onCopy,
}: {
  title: string
  value: string
  onCopy: () => void
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{title}</p>
        <Button type="button" size="sm" variant="outline" onClick={onCopy} disabled={!value}>
          <Copy className="size-3.5 mr-1" />
          Copy
        </Button>
      </div>
      <pre className="text-[11px] leading-relaxed whitespace-pre-wrap break-all rounded-lg bg-slate-100 p-3 min-h-[120px] max-h-48 overflow-auto">
        {value || 'Generate a key to see this snippet'}
      </pre>
    </div>
  )
}
