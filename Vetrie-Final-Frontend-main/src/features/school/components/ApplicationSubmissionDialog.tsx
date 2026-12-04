import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Eye, Pencil } from 'lucide-react'
import type { Admission } from '../types/admission'
import { ADMISSION_STATUS_LABELS, normalizeAdmissionStatus } from '../types/admission'
import { AdmissionStatusBadge } from './StatusBadges'
import {
  schoolService,
  type ApplicationFormField,
} from '../services/schoolService'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Textarea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'

const ASSIGNABLE_KEYS = [
  'applicantFirstName',
  'applicantLastName',
  'dateOfBirth',
  'gender',
  'applyingForClass',
  'bloodGroup',
  'nationality',
  'aadhaarNumber',
  'motherTongue',
  'currentAddress',
  'permanentAddress',
  'parentName',
  'parentPhone',
  'parentEmail',
  'notes',
] as const

export function getApplicationFieldValue(admission: Admission, key: string): string {
  const fromForm = admission.applicationFormData?.[key]
  if (fromForm != null && String(fromForm).trim() !== '') return String(fromForm)

  if (key === 'previousInstitution') {
    const prev = admission.academicHistory?.previousInstitution
    if (prev != null && String(prev).trim() !== '') return String(prev)
  }

  const top = (admission as unknown as Record<string, unknown>)[key]
  if (top != null && String(top).trim() !== '') return String(top)

  return ''
}

function FieldDisplay({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-[var(--color-muted)]">{label}</p>
      <p className="mt-0.5 break-words text-sm font-medium">{value || '—'}</p>
    </div>
  )
}

export interface ApplicationSubmissionDialogProps {
  admission: Admission | null
  fields: ApplicationFormField[]
  mode: 'view' | 'edit'
  open: boolean
  onClose: () => void
  onSaved?: (admission: Admission) => void
  onSwitchMode?: (mode: 'view' | 'edit') => void
}

export function ApplicationSubmissionDialog({
  admission,
  fields,
  mode,
  open,
  onClose,
  onSaved,
  onSwitchMode,
}: ApplicationSubmissionDialogProps) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  const visibleFields = useMemo(() => {
    const sorted = [...fields].sort((a, b) => a.order - b.order)
    if (!admission) return sorted.filter((f) => f.enabled)
    return sorted.filter((f) => f.enabled || getApplicationFieldValue(admission, f.key) !== '')
  }, [fields, admission])

  useEffect(() => {
    if (!open || !admission) return
    const next: Record<string, string> = {}
    for (const field of visibleFields) {
      next[field.key] = getApplicationFieldValue(admission, field.key)
    }
    setValues(next)
  }, [open, admission, visibleFields, mode])

  const setValue = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  const handleSave = async () => {
    if (!admission) return

    for (const field of visibleFields) {
      if (!field.required) continue
      if (!(values[field.key] ?? '').trim()) {
        toast.error(`${field.label} is required`)
        return
      }
    }

    setSaving(true)
    try {
      const answers: Record<string, unknown> = {
        ...(admission.applicationFormData ?? {}),
      }
      for (const field of visibleFields) {
        answers[field.key] = (values[field.key] ?? '').trim()
      }

      const patch: Partial<Admission> & Record<string, unknown> = {
        applicationFormData: answers,
      }

      for (const key of ASSIGNABLE_KEYS) {
        if (!(key in answers)) continue
        const value = String(answers[key] ?? '').trim()
        if (key === 'gender') {
          if (value === 'male' || value === 'female' || value === 'other') {
            patch.gender = value
          }
          continue
        }
        patch[key] = value
      }

      if ('previousInstitution' in answers) {
        patch.academicHistory = {
          ...(admission.academicHistory ?? {}),
          previousInstitution: String(answers.previousInstitution ?? ''),
        }
      }

      const saved = await schoolService.updateAdmission(admission.id, patch)
      toast.success('Application details updated')
      onSaved?.(saved)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save application')
    } finally {
      setSaving(false)
    }
  }

  if (!admission) return null

  const status = normalizeAdmissionStatus(admission.status)

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {mode === 'edit' ? (
              <>
                <Pencil className="h-4 w-4" />
                Edit application
              </>
            ) : (
              <>
                <Eye className="h-4 w-4" />
                Application submission
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {admission.applicationNumber
              ? `Application ${admission.applicationNumber}`
              : `${admission.applicantFirstName} ${admission.applicantLastName}`}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/10 px-3 py-2">
          <AdmissionStatusBadge status={admission.status} />
          <span className="text-xs text-[var(--color-muted)]">
            {ADMISSION_STATUS_LABELS[status] ?? admission.status}
          </span>
          <span className="text-xs text-[var(--color-muted)]">
            Submitted:{' '}
            {admission.applicationSubmittedAt
              ? formatDate(admission.applicationSubmittedAt)
              : 'Not submitted'}
          </span>
        </div>

        {mode === 'view' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {visibleFields.length === 0 ? (
              <p className="text-sm text-[var(--color-muted)] sm:col-span-2">
                No application form fields configured.
              </p>
            ) : (
              visibleFields.map((field) => (
                <div
                  key={field.key}
                  className={field.type === 'textarea' ? 'sm:col-span-2' : undefined}
                >
                  <FieldDisplay
                    label={field.label}
                    value={getApplicationFieldValue(admission, field.key)}
                  />
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {visibleFields.map((field) => (
              <div
                key={field.key}
                className={field.type === 'textarea' || field.type === 'select' ? 'sm:col-span-2' : undefined}
              >
                {field.type === 'textarea' ? (
                  <Textarea
                    label={`${field.label}${field.required ? ' *' : ''}`}
                    rows={3}
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValue(field.key, e.target.value)}
                  />
                ) : field.type === 'select' ? (
                  <div className="space-y-1.5">
                    <p className="text-sm font-medium">
                      {field.label}
                      {field.required ? ' *' : ''}
                    </p>
                    <Select
                      value={values[field.key] || undefined}
                      onValueChange={(v) => setValue(field.key, v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select…" />
                      </SelectTrigger>
                      <SelectContent>
                        {(field.options ?? []).map((opt) => (
                          <SelectItem key={opt} value={opt}>
                            {opt}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <Input
                    label={`${field.label}${field.required ? ' *' : ''}`}
                    type={field.type === 'number' ? 'number' : field.type}
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValue(field.key, e.target.value)}
                  />
                )}
              </div>
            ))}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          {mode === 'view' && onSwitchMode && (
            <Button type="button" variant="outline" onClick={() => onSwitchMode('edit')}>
              <Pencil className="mr-2 h-4 w-4" />
              Edit
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            {mode === 'view' ? 'Close' : 'Cancel'}
          </Button>
          {mode === 'edit' && (
            <Button type="button" onClick={() => void handleSave()} disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
