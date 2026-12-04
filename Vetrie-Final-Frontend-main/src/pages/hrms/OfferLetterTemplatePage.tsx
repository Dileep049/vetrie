import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { FileText, Save } from 'lucide-react'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { hrRequisitionService, type OfferLetterPlaceholder } from '@/features/hrms/services/hrRequisitionService'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Textarea,
} from '@/components/ui'

const EDITOR_ROLES = new Set(['hr', 'admin', 'super_admin'])

export default function OfferLetterTemplatePage() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const canEdit = EDITOR_ROLES.has(user?.role ?? '')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [placeholders, setPlaceholders] = useState<OfferLetterPlaceholder[]>([])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const data = await hrRequisitionService.getOfferLetterTemplate(scope.tenantId, scope.schoolId)
        if (cancelled) return
        setSubject(data.subject)
        setBody(data.body)
        setPlaceholders(data.placeholders ?? [])
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to load template')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [scope.tenantId, scope.schoolId])

  const insertToken = (key: string) => {
    const token = `{{${key}}}`
    setBody((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') || !prev ? '' : ' '}${token}`)
  }

  const onSave = async () => {
    if (!canEdit) return
    setSaving(true)
    try {
      const saved = await hrRequisitionService.saveOfferLetterTemplate(
        { subject: subject.trim(), body: body.trim() },
        scope.tenantId,
        scope.schoolId,
      )
      setSubject(saved.subject)
      setBody(saved.body)
      toast.success('Offer letter template saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Offer letter template"
        description="HR, Admin, and Super Admin can edit this school template. Placeholders are filled when an offer is released. Sending uses Settings → Email (SMTP)."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="h-5 w-5" />
            Default letter
          </CardTitle>
          <CardDescription>
            Tokens like {'{{candidateName}}'} are replaced with the candidate and offer details at send time. You can still edit the filled letter before sending.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <p className="text-sm text-[var(--color-muted)]">Loading…</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {placeholders.map((p) => (
                  <Button
                    key={p.key}
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!canEdit}
                    onClick={() => insertToken(p.key)}
                    title={p.label}
                  >
                    {`{{${p.key}}}`}
                  </Button>
                ))}
              </div>
              <Input
                label="Email subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={!canEdit}
              />
              <Textarea
                label="Letter body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                disabled={!canEdit}
                className="min-h-[320px] font-mono text-sm"
              />
              {canEdit && (
                <Button onClick={() => void onSave()} disabled={saving}>
                  <Save className="mr-2 h-4 w-4" />
                  {saving ? 'Saving…' : 'Save template'}
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
