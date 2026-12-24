import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  Mail,
  Save,
  Send,
  ArrowLeft,
} from 'lucide-react'
import type { Admission } from '../types/admission'
import { APP_NAME } from '@/constants/app'
import {
  schoolService,
  type ApplicationPreviewData,
} from '../services/schoolService'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@/components/ui'
import toast from 'react-hot-toast'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  admission: Admission | null
  onSent: (updated: Admission) => void
}

const STATE_BADGE: Record<
  ApplicationPreviewData['fieldStates'][string],
  { label: string; cls: string }
> = {
  reconfirmed_by_cre: {
    label: 'Reconfirmed by CRE',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  prefilled_from_enquiry: {
    label: 'Pre-filled from Enquiry',
    cls: 'bg-sky-50 text-[#082B4C] border-sky-200',
  },
  missing: {
    label: 'Missing Information',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  to_be_completed_by_parent: {
    label: 'To Be Completed by Parent',
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
  },
}

export function ApplicationPreviewDialog({
  open,
  onOpenChange,
  admission,
  onSent,
}: Props) {
  const [step, setStep] = useState<'summary' | 'preview'>('summary')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [sending, setSending] = useState(false)
  const [editing, setEditing] = useState(false)
  const [preview, setPreview] = useState<ApplicationPreviewData | null>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [reconfirmChecked, setReconfirmChecked] = useState(false)
  const [dirtyAfterConfirm, setDirtyAfterConfirm] = useState(false)
  const [lastError, setLastError] = useState<string | null>(null)

  async function loadPreview(id: string) {
    setLoading(true)
    setLastError(null)
    try {
      const data = await schoolService.getApplicationPreview(id)
      setPreview(data)
      const nextDraft: Record<string, string> = {}
      for (const f of data.fields) {
        nextDraft[f.key] = data.prefill[f.key] != null ? String(data.prefill[f.key]) : ''
      }
      setDraft(nextDraft)
      setReconfirmChecked(data.previewReconfirmed)
      setDirtyAfterConfirm(false)
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Unable to load application preview')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open || !admission) return
    setStep('summary')
    setEditing(false)
    void loadPreview(admission.id)
  }, [open, admission])

  if (!admission) return null

  function updateField(key: string, val: string) {
    setDraft((prev) => ({ ...prev, [key]: val }))
    if (reconfirmChecked) {
      setReconfirmChecked(false)
      setDirtyAfterConfirm(true)
    }
  }

  async function handleSaveDraft(reconfirm = false) {
    if (!admission) return
    setSaving(true)
    setLastError(null)
    try {
      const updated = await schoolService.saveApplicationPreview(admission.id, draft, reconfirm)
      setPreview(updated)
      setReconfirmChecked(updated.previewReconfirmed)
      setDirtyAfterConfirm(false)
      toast.success(
        reconfirm ? 'Pre-filled details reconfirmed' : 'Draft saved. Reconfirm before sending.',
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      setLastError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmAndSend() {
    if (!admission || !preview) return
    if (!reconfirmChecked) {
      toast.error('Please review and check the reconfirmation box first.')
      return
    }
    setSending(true)
    setLastError(null)
    try {
      // Save + reconfirm current values so snapshot hash matches before dispatch
      const savedPreview = await schoolService.saveApplicationPreview(admission.id, draft, true)
      const res = await schoolService.sendApplicationLink(admission.id, {
        reconfirmed: true,
        snapshotHash: savedPreview.snapshotHash,
      })
      toast.success('Application link emailed to parent')
      if (res.applicationLink) {
        try {
          await navigator.clipboard.writeText(res.applicationLink)
        } catch {
          /* ignore */
        }
      }
      onSent(res.admission)
      onOpenChange(false)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send application link'
      setLastError(msg)
      toast.error(msg)
    } finally {
      setSending(false)
    }
  }

  const feeBlocked = Boolean(preview?.registrationFeeRequired && !preview?.feeConfirmed)
  const canSendFromSummary = Boolean(preview?.canSendLink && !dirtyAfterConfirm)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`${
          step === 'preview' ? 'max-w-4xl' : 'max-w-xl'
        } max-h-[90dvh] overflow-y-auto`}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-[#008C95]" />
            {step === 'summary'
              ? 'Review & Send Application Form'
              : 'Application Form Preview (Parent View)'}
          </DialogTitle>
          <DialogDescription>
            {step === 'summary'
              ? 'Verify applicant details and preview the form before emailing the parent link.'
              : 'Inspect all pre-filled fields from the enquiry and confirm accuracy before sending.'}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-10 text-center text-sm text-[#52677D]">Loading application preview...</div>
        ) : (
          <>
            {lastError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-rose-600" />
                <span>{lastError}</span>
              </div>
            )}

            {feeBlocked && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
                Registration fee confirmation by the Accounts Team is required before the application link can be sent.
              </div>
            )}

            {step === 'summary' && preview && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#CBE0EE] bg-[#EDF6FA]/60 p-4 text-sm">
                  <div>
                    <p className="text-xs text-[#52677D]">Applicant</p>
                    <p className="font-semibold text-[#082B4C]">
                      {`${preview.prefill.applicantFirstName || ''} ${preview.prefill.applicantLastName || ''}`.trim() || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#52677D]">Applied Grade</p>
                    <p className="font-semibold text-[#082B4C]">
                      {String(preview.prefill.applyingForClass || '—')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#52677D]">Recipient Parent</p>
                    <p className="font-medium text-[#082B4C]">
                      {String(preview.prefill.parentName || '—')}
                    </p>
                    <p className="text-xs text-[#52677D]">
                      {String(preview.prefill.parentEmail || 'No email')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#52677D]">Preview Verification</p>
                    {canSendFromSummary ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 mt-0.5">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Reconfirmed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 mt-0.5">
                        <AlertCircle className="h-3.5 w-3.5" /> Preview & Reconfirmation Required
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border p-3.5 text-xs text-[#52677D] space-y-1">
                  <p className="font-semibold text-[#082B4C]">Pre-send policy</p>
                  <p>
                    Confidential internal CRE remarks and Accounts payment notes are automatically hidden from the parent-facing application form.
                  </p>
                  <p>
                    Mandatory documents configured for this grade: <strong>{preview.requiredDocuments.filter((d) => d.required).length}</strong>.
                  </p>
                </div>

                <DialogFooter className="pt-2">
                  <Button variant="outline" onClick={() => onOpenChange(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setStep('preview')}
                    className="gap-1.5"
                  >
                    <Eye className="h-4 w-4 text-[#008C95]" />
                    Preview Application
                  </Button>
                  <Button
                    disabled={!canSendFromSummary || feeBlocked || sending}
                    onClick={() => void handleConfirmAndSend()}
                    className="gap-1.5"
                  >
                    <Send className="h-4 w-4" />
                    {sending ? 'Sending...' : 'Send Application Link'}
                  </Button>
                </DialogFooter>
              </div>
            )}

            {step === 'preview' && preview && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#CBE0EE] bg-gradient-to-r from-[#082B4C] to-[#008C95] p-4 text-white flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-cyan-100">
                      {preview.school?.name || APP_NAME}
                    </p>
                    <h3 className="text-lg font-bold">
                      Online Admission Application — {String(preview.prefill.applyingForClass || '')}
                    </h3>
                    <p className="text-xs text-cyan-100">
                      Application No: {preview.applicationNumber || 'Will be assigned on send'}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="bg-white/10 text-white border-white/30 hover:bg-white/20 gap-1.5"
                    onClick={() => setEditing((v) => !v)}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {editing ? 'Preview Mode' : 'Edit Details'}
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {preview.fields.map((field) => {
                    const state = preview.fieldStates[field.key] ?? 'to_be_completed_by_parent'
                    const badge = STATE_BADGE[state]
                    const val = draft[field.key] ?? ''
                    return (
                      <div
                        key={field.key}
                        className={`rounded-xl border p-3 bg-white ${
                          field.type === 'textarea' ? 'md:col-span-2' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <Label className="text-xs font-semibold text-[#082B4C]">
                            {field.label}
                            {field.required ? ' *' : ''}
                          </Label>
                          <Badge className={`border text-[10px] font-medium ${badge.cls}`}>
                            {badge.label}
                          </Badge>
                        </div>
                        {editing ? (
                          field.type === 'textarea' ? (
                            <Textarea
                              rows={2}
                              value={val}
                              onChange={(e) => updateField(field.key, e.target.value)}
                            />
                          ) : field.type === 'select' && field.options?.length ? (
                            <Select
                              value={val || undefined}
                              onValueChange={(v) => updateField(field.key, v)}
                            >
                              <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                              <SelectContent>
                                {field.options.map((opt) => (
                                  <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Input
                              type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
                              value={val}
                              onChange={(e) => updateField(field.key, e.target.value)}
                            />
                          )
                        ) : (
                          <p className="text-sm text-[#0B1F3A] min-h-[20px]">
                            {val || <span className="text-slate-400 italic">Not provided yet</span>}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="rounded-xl border p-3.5 bg-[#F8FCFE] space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#52677D] flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-[#008C95]" />
                    Document Upload Section Included in Parent Form
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {preview.requiredDocuments.map((doc) => (
                      <span
                        key={doc.key}
                        className="rounded-full border border-[#CBE0EE] bg-white px-2.5 py-1 text-xs text-[#082B4C]"
                      >
                        {doc.label}{doc.required ? ' *' : ''}
                      </span>
                    ))}
                  </div>
                </div>

                <label className="flex items-start gap-2.5 rounded-xl border border-[#008C95]/30 bg-[#EDF6FA]/60 p-3 cursor-pointer">
                  <Checkbox
                    checked={reconfirmChecked}
                    onCheckedChange={(checked) => {
                      setReconfirmChecked(Boolean(checked))
                      setDirtyAfterConfirm(false)
                    }}
                  />
                  <span className="text-sm font-medium text-[#082B4C]">
                    I have reviewed and reconfirmed the available applicant and parent information.
                  </span>
                </label>

                <DialogFooter className="pt-2 flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setStep('summary')} className="gap-1.5">
                    <ArrowLeft className="h-4 w-4" /> Back
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => void handleSaveDraft(false)}
                    className="gap-1.5"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? 'Saving...' : 'Save Draft'}
                  </Button>
                  <Button
                    type="button"
                    disabled={!reconfirmChecked || feeBlocked || sending}
                    onClick={() => void handleConfirmAndSend()}
                    className="gap-1.5"
                  >
                    <Send className="h-4 w-4" />
                    {sending ? 'Sending...' : 'Confirm & Send Link'}
                  </Button>
                </DialogFooter>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
