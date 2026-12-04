import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Mail, Send } from 'lucide-react'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { schoolService, type SmtpSettings } from '@/features/school/services/schoolService'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Switch,
} from '@/components/ui'

const empty: SmtpSettings & { password: string } = {
  enabled: false,
  host: '',
  port: 587,
  secure: false,
  username: '',
  passwordSet: false,
  fromEmail: '',
  fromName: '',
  password: '',
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizeHost(host: string): string {
  const h = host.trim().toLowerCase()
  if (h === 'smtp.google.com' || h === 'gmail.com' || h === 'googlemail.com') return 'smtp.gmail.com'
  if (h === 'smtp.office365.com' || h === 'outlook.com' || h === 'hotmail.com') return 'smtp.office365.com'
  return host.trim()
}

export default function EmailSmtpPage() {
  const scope = useTenantScope()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [form, setForm] = useState(empty)
  const [testTo, setTestTo] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const data = await schoolService.getSmtpSettings(scope.tenantId)
        if (!cancelled) {
          setForm({
            ...data,
            fromName: data.fromName ?? '',
            password: '',
          })
          if (data.fromEmail && EMAIL_RE.test(data.fromEmail)) {
            setTestTo((prev) => prev || data.fromEmail)
          }
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to load SMTP settings')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [scope.tenantId])

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      if (key === 'port') {
        const port = Number(value) || 587
        if (port === 465) next.secure = true
        if (port === 587) next.secure = false
      }
      if (key === 'host' && typeof value === 'string') {
        next.host = normalizeHost(value)
      }
      return next
    })
  }

  const validateForSend = (requirePasswordInForm: boolean): string | null => {
    if (!form.host.trim()) return 'SMTP host is required'
    if (!form.username.trim()) return 'SMTP username is required'
    if (requirePasswordInForm && !form.password.trim() && !form.passwordSet) {
      return 'SMTP password is required'
    }
    if (!form.fromEmail.trim() || !EMAIL_RE.test(form.fromEmail.trim())) {
      return 'From email must be a full address (e.g. admissions@school.com)'
    }
    return null
  }

  const buildPayload = () => {
    const port = Number(form.port) || 587
    const payload: Partial<SmtpSettings> & { password?: string } = {
      enabled: form.enabled,
      host: normalizeHost(form.host),
      port,
      secure: port === 465 ? true : form.secure,
      username: form.username.trim(),
      fromEmail: form.fromEmail.trim(),
      fromName: form.fromName.trim(),
    }
    if (form.password.trim()) payload.password = form.password.trim()
    return payload
  }

  const onSave = async () => {
    if (form.enabled) {
      const err = validateForSend(false)
      if (err) {
        toast.error(err)
        return
      }
      if (!form.password.trim() && !form.passwordSet) {
        toast.error('SMTP password is required when enabling email')
        return
      }
    } else if (form.fromEmail.trim() && !EMAIL_RE.test(form.fromEmail.trim())) {
      toast.error('From email must be a full address (e.g. admissions@school.com)')
      return
    }

    setSaving(true)
    try {
      const data = await schoolService.updateSmtpSettings(buildPayload(), scope.tenantId)
      setForm({ ...data, fromName: data.fromName ?? '', password: '' })
      if (data.enabled) {
        toast.success('SMTP settings saved — email sending is on')
      } else {
        toast.success('SMTP settings saved (email sending is still off — flip the switch to enable)')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const onTest = async () => {
    if (!testTo.trim() || !EMAIL_RE.test(testTo.trim())) {
      toast.error('Enter a valid test recipient email')
      return
    }

    const validationError = validateForSend(false)
    if (validationError) {
      toast.error(validationError)
      return
    }
    if (!form.password.trim() && !form.passwordSet) {
      toast.error('Save an SMTP password before sending a test')
      return
    }

    setTesting(true)
    try {
      // Persist current form first (including enable) so the test uses what you see on screen
      const saved = await schoolService.updateSmtpSettings(
        { ...buildPayload(), enabled: true },
        scope.tenantId,
      )
      setForm({ ...saved, fromName: saved.fromName ?? '', password: '', enabled: true })
      await schoolService.sendSmtpTest(testTo.trim(), scope.tenantId)
      toast.success(`Test email sent to ${testTo.trim()}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Test email failed')
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Email (SMTP)"
        description="Configure this school tenant’s outgoing mail. Application links and other notices are sent using these settings."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Mail className="h-5 w-5" />
            Tenant SMTP
          </CardTitle>
          <CardDescription>
            Each tenant uses its own host, credentials, and from-address. Leave password blank when saving to keep the existing one.
            For Gmail use host <strong>smtp.gmail.com</strong>, port 587, and an App Password.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <p className="text-sm text-[var(--color-muted)]">Loading…</p>
          ) : (
            <>
              <div className="flex items-center justify-between rounded-lg border border-[var(--color-border)] px-4 py-3">
                <div>
                  <p className="text-sm font-medium">Enable email sending</p>
                  <p className="text-xs text-[var(--color-muted)]">
                    Must be on (and saved) or application emails will not send
                  </p>
                </div>
                <Switch checked={form.enabled} onCheckedChange={(v) => set('enabled', v)} />
              </div>

              {!form.enabled && (
                <p className="rounded-lg bg-[var(--color-warning)]/10 px-3 py-2 text-sm text-[var(--color-warning)]">
                  Email sending is currently off. Turn the switch on and save, or use “Send test” which saves and enables automatically.
                </p>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="SMTP host"
                  value={form.host}
                  onChange={(e) => set('host', e.target.value)}
                  onBlur={() => set('host', normalizeHost(form.host))}
                  placeholder="smtp.gmail.com"
                />
                <Input
                  label="Port"
                  type="number"
                  value={String(form.port)}
                  onChange={(e) => set('port', Number(e.target.value) || 587)}
                />
                <Input
                  label="Username"
                  value={form.username}
                  onChange={(e) => set('username', e.target.value)}
                  autoComplete="off"
                  placeholder="you@gmail.com"
                />
                <Input
                  label={form.passwordSet ? 'Password (leave blank to keep)' : 'Password'}
                  type="password"
                  value={form.password}
                  onChange={(e) => set('password', e.target.value)}
                  autoComplete="new-password"
                />
                <Input
                  label="From email"
                  type="email"
                  value={form.fromEmail}
                  onChange={(e) => set('fromEmail', e.target.value)}
                  placeholder="you@gmail.com"
                />
                <Input
                  label="From name"
                  value={form.fromName}
                  onChange={(e) => set('fromName', e.target.value)}
                  placeholder="School Admissions"
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border border-[var(--color-border)] px-4 py-3">
                <div>
                  <p className="text-sm font-medium">Use TLS / secure (port 465)</p>
                  <p className="text-xs text-[var(--color-muted)]">Usually off for port 587 with STARTTLS</p>
                </div>
                <Switch checked={form.secure} onCheckedChange={(v) => set('secure', v)} />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void onSave()} disabled={saving || testing}>
                  {saving ? 'Saving…' : 'Save SMTP settings'}
                </Button>
              </div>

              <div className="border-t border-[var(--color-border)] pt-4 space-y-3">
                <p className="text-sm font-medium">Send test email</p>
                <p className="text-xs text-[var(--color-muted)]">
                  Saves your current settings, enables sending, then delivers a test message.
                </p>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <Input
                      label="Recipient"
                      type="email"
                      value={testTo}
                      onChange={(e) => setTestTo(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </div>
                  <Button variant="outline" onClick={() => void onTest()} disabled={testing || saving}>
                    <Send className="mr-2 h-4 w-4" />
                    {testing ? 'Sending…' : 'Send test'}
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
