import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { WebsiteCareersEmbedPanel } from '@/features/hrms/components/WebsiteCareersEmbedPanel'
import { apiGet, apiPut } from '@/lib/http'
import { Button, Card, CardContent, Input, Switch } from '@/components/ui'

interface FormField {
  key: string
  label: string
  type: string
  enabled: boolean
  required: boolean
  order: number
}

export default function CareersFormConfigPage() {
  const [fields, setFields] = useState<FormField[]>([])
  const [requiredDocs, setRequiredDocs] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const config = await apiGet<{ fields: FormField[]; requiredDocs: string[] }>('/hrms/careers/form-config')
        if (cancelled) return
        setFields(config.fields || [])
        setRequiredDocs((config.requiredDocs || []).join(', '))
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to load careers form')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [])

  const save = async () => {
    setSaving(true)
    try {
      await apiPut('/hrms/careers/form-config', {
        fields,
        requiredDocs: requiredDocs.split(',').map((s) => s.trim()).filter(Boolean),
      })
      toast.success('Careers form saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="text-sm text-[var(--color-muted)]">Loading…</p>

  return (
    <div className="space-y-6">
      <PageHeader
        title="Careers application form"
        description="Website embed (same pattern as Student Enquiry) plus field configuration for public job applications."
      />

      <WebsiteCareersEmbedPanel />

      <Card>
        <CardContent className="p-4 space-y-4">
          <p className="text-sm font-medium">Application form fields</p>
          {fields.map((field, index) => (
            <div key={field.key} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center border-b border-[var(--color-border)] pb-3">
              <Input
                label="Label"
                value={field.label}
                onChange={(e) => {
                  const next = [...fields]
                  next[index] = { ...field, label: e.target.value }
                  setFields(next)
                }}
              />
              <Input label="Key" value={field.key} disabled />
              <div className="flex items-center gap-2 pt-5">
                <Switch
                  checked={field.enabled}
                  onCheckedChange={(checked) => {
                    const next = [...fields]
                    next[index] = { ...field, enabled: checked }
                    setFields(next)
                  }}
                />
                <span className="text-sm">Enabled</span>
              </div>
              <div className="flex items-center gap-2 pt-5">
                <Switch
                  checked={field.required}
                  onCheckedChange={(checked) => {
                    const next = [...fields]
                    next[index] = { ...field, required: checked }
                    setFields(next)
                  }}
                />
                <span className="text-sm">Required</span>
              </div>
            </div>
          ))}
          <Input
            label="Required documents (comma-separated)"
            value={requiredDocs}
            onChange={(e) => setRequiredDocs(e.target.value)}
          />
          <div className="flex justify-end">
            <Button onClick={save} isLoading={saving}>Save form</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
