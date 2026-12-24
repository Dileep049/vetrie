import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, FileText, Save, Send, Upload, AlertCircle } from 'lucide-react'
import { API_BASE_URL, APP_NAME } from '@/constants/app'
import type { ApplicationFormField } from '@/features/school/services/schoolService'
import type { AdmissionDocumentRecord } from '@/features/school/types/admission'

interface PublicApplicationPayload {
  applicationNumber?: string
  enquiryId?: string
  school?: { name?: string }
  status: string
  submitted: boolean
  submittedAt?: string
  expiresAt?: string
  fields: ApplicationFormField[]
  requiredDocuments?: AdmissionDocumentRecord[]
  prefill: Record<string, unknown>
  declarations?: { accurateInfo?: boolean; termsAccepted?: boolean }
}

const DOC_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  not_uploaded: { label: 'Not Uploaded', cls: 'bg-slate-100 text-slate-600' },
  received: { label: 'Uploaded', cls: 'bg-sky-100 text-sky-800' },
  pending_verification: { label: 'Pending Verification', cls: 'bg-amber-100 text-amber-800' },
  verified: { label: 'Verified', cls: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: 'Rejected — Re-upload Required', cls: 'bg-rose-100 text-rose-800' },
  reupload_requested: { label: 'Re-upload Requested', cls: 'bg-orange-100 text-orange-800' },
  resubmitted: { label: 'Resubmitted', cls: 'bg-indigo-100 text-indigo-800' },
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Failed to read selected file'))
    reader.readAsDataURL(file)
  })
}

export default function EmbedApplicationPage() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''

  const [payload, setPayload] = useState<PublicApplicationPayload | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [savingDraft, setSavingDraft] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [uploadingDocKey, setUploadingDocKey] = useState<string | null>(null)
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; message: string } | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [accurateInfo, setAccurateInfo] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)

  useEffect(() => {
    if (!token) {
      setLoadError('Missing application token')
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/public/application/${encodeURIComponent(token)}`)
        const body = await res.json()
        if (!res.ok || !body.success) throw new Error(body.message ?? 'Failed to load application')
        if (cancelled) return
        const data = body.data as PublicApplicationPayload
        setPayload(data)
        const next: Record<string, string> = {}
        for (const field of data.fields ?? []) {
          const raw = data.prefill?.[field.key]
          next[field.key] = raw == null ? '' : String(raw)
        }
        setValues(next)
        setAccurateInfo(Boolean(data.declarations?.accurateInfo))
        setTermsAccepted(Boolean(data.declarations?.termsAccepted))
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load form')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [token])

  const docs = useMemo(() => payload?.requiredDocuments ?? [], [payload])
  const missingMandatoryDocs = useMemo(
    () => docs.filter((d) => d.required && !d.hasFile && !d.fileUrl && d.receiptStatus !== 'received'),
    [docs],
  )
  const hasReuploadRequired = useMemo(
    () => docs.some((d) => d.verificationStatus === 'rejected' || d.verificationStatus === 'reupload_requested'),
    [docs],
  )

  const canSubmit = useMemo(() => {
    if (!payload || payload.submitted) return false
    const fieldsOk = (payload.fields ?? []).every((f) => {
      if (!f.required) return true
      return Boolean((values[f.key] ?? '').trim())
    })
    return fieldsOk && missingMandatoryDocs.length === 0 && accurateInfo && termsAccepted
  }, [payload, values, missingMandatoryDocs.length, accurateInfo, termsAccepted])

  const buildFormPayload = () => {
    const bodyPayload: Record<string, unknown> = {}
    for (const field of payload?.fields ?? []) {
      bodyPayload[field.key] = (values[field.key] ?? '').trim()
    }
    bodyPayload.declarations = { accurateInfo, termsAccepted }
    return bodyPayload
  }

  const handleSaveDraft = async () => {
    if (!token || !payload || payload.submitted || savingDraft) return
    setSavingDraft(true)
    setStatus(null)
    try {
      const res = await fetch(`${API_BASE_URL}/public/application/${encodeURIComponent(token)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildFormPayload()),
      })
      const body = await res.json()
      if (!res.ok || !body.success) throw new Error(body.message ?? 'Could not save draft')
      setPayload((prev) => (prev ? { ...prev, status: body.data?.status ?? 'application_in_progress' } : prev))
      setStatus({ type: 'ok', message: 'Draft saved. You can return anytime before the link expires.' })
    } catch (err) {
      setStatus({ type: 'err', message: err instanceof Error ? err.message : 'Failed to save draft' })
    } finally {
      setSavingDraft(false)
    }
  }

  const handleUploadDocument = async (doc: AdmissionDocumentRecord, file: File | undefined) => {
    if (!file || !token) return
    if (file.size > 5 * 1024 * 1024) {
      setStatus({ type: 'err', message: `${doc.label}: Image/PDF size should be 5 MB or less.` })
      return
    }
    setUploadingDocKey(doc.key)
    setStatus(null)
    try {
      const imageBase64 = await readFileAsBase64(file)
      const res = await fetch(`${API_BASE_URL}/public/application/${encodeURIComponent(token)}/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentKey: doc.key,
          fileName: file.name,
          mimeType: file.type,
          imageBase64,
        }),
      })
      const body = await res.json()
      if (!res.ok || !body.success) throw new Error(body.message ?? 'Document upload failed')
      const updatedDoc = body.data?.document as AdmissionDocumentRecord | undefined
      if (updatedDoc) {
        setPayload((prev) => {
          if (!prev) return prev
          const nextDocs = (prev.requiredDocuments ?? []).map((item) =>
            item.key === doc.key ? { ...updatedDoc, hasFile: true } : item,
          )
          return { ...prev, requiredDocuments: nextDocs }
        })
      }
      setStatus({ type: 'ok', message: `${doc.label} uploaded successfully.` })
    } catch (err) {
      setStatus({ type: 'err', message: err instanceof Error ? err.message : 'Document upload failed' })
    } finally {
      setUploadingDocKey(null)
    }
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token || submitting || !payload || payload.submitted) return
    if (!accurateInfo || !termsAccepted) {
      setStatus({ type: 'err', message: 'Please accept both accuracy and consent declarations before submitting.' })
      return
    }
    if (missingMandatoryDocs.length > 0) {
      setStatus({
        type: 'err',
        message: `Please upload required document(s): ${missingMandatoryDocs.map((d) => d.label).join(', ')}`,
      })
      return
    }
    setSubmitting(true)
    setStatus(null)
    try {
      const res = await fetch(`${API_BASE_URL}/public/application/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildFormPayload()),
      })
      const body = await res.json()
      if (!res.ok || !body.success) throw new Error(body.message ?? 'Submission failed')
      setPayload((prev) => (prev ? { ...prev, submitted: true, status: 'application_submitted' } : prev))
      setStatus({
        type: 'ok',
        message: `Application submitted${body.data?.applicationNumber ? ` (${body.data.applicationNumber})` : ''}.`,
      })
    } catch (err) {
      setStatus({ type: 'err', message: err instanceof Error ? err.message : 'Submission failed' })
    } finally {
      setSubmitting(false)
    }
  }

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EDF6FA] p-6">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-600" />
          <p className="mt-2 text-sm font-medium text-rose-700">{loadError}</p>
        </div>
      </div>
    )
  }

  if (!payload) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EDF6FA] p-6">
        <p className="text-sm text-[#52677D]">Loading application…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#EDF6FA] to-white py-10 px-4">
      <div className="mx-auto w-full max-w-2xl rounded-2xl border border-[#D5E6F2] bg-white p-6 shadow-sm space-y-6">
        <div className="rounded-xl bg-gradient-to-r from-[#061D35] via-[#082B4C] to-[#008C95] p-5 text-white">
          <p className="text-xs uppercase tracking-wider text-cyan-100">
            {payload.school?.name || APP_NAME}
          </p>
          <h1 className="mt-1 text-xl font-bold">Student Admission Application</h1>
          <p className="mt-1 text-xs text-cyan-100">
            {payload.applicationNumber ? `Application ${payload.applicationNumber}` : 'Complete the form below'}
            {payload.expiresAt ? ` · Valid until ${payload.expiresAt.slice(0, 10)}` : ''}
          </p>
        </div>

        {payload.submitted && !hasReuploadRequired ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>This application has been submitted. Thank you.</span>
          </div>
        ) : (
          <form className="space-y-6" onSubmit={(e) => void onSubmit(e)}>
            {payload.submitted && hasReuploadRequired && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                Your application was submitted. Please re-upload the flagged document(s) below.
              </div>
            )}

            {!payload.submitted && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(payload.fields ?? []).map((field) => (
                  <div key={field.key} className={field.type === 'textarea' ? 'sm:col-span-2' : ''}>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#082B4C]">
                      {field.label}
                      {field.required ? <span className="text-rose-500"> *</span> : null}
                    </label>
                    {field.type === 'textarea' ? (
                      <textarea
                        className="w-full rounded-xl border border-[#C9DFEE] px-3 py-2 text-sm outline-none focus:border-[#008C95]"
                        rows={3}
                        value={values[field.key] ?? ''}
                        onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
                        required={field.required}
                      />
                    ) : field.type === 'select' ? (
                      <select
                        className="w-full rounded-xl border border-[#C9DFEE] bg-white px-3 py-2 text-sm outline-none focus:border-[#008C95]"
                        value={values[field.key] ?? ''}
                        onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
                        required={field.required}
                      >
                        <option value="">Select…</option>
                        {(field.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={field.type}
                        className="w-full rounded-xl border border-[#C9DFEE] px-3 py-2 text-sm outline-none focus:border-[#008C95]"
                        value={values[field.key] ?? ''}
                        onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
                        required={field.required}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {docs.length > 0 && (
              <div className="space-y-3 rounded-xl border border-[#D5E6F2] bg-[#F8FCFE] p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#082B4C] flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-[#008C95]" />
                    Required Documents (JPG, PNG, WebP, or PDF up to 5 MB)
                  </p>
                </div>
                <div className="space-y-2.5">
                  {docs.map((doc) => {
                    const st = DOC_STATUS_LABELS[doc.verificationStatus] || DOC_STATUS_LABELS.not_uploaded
                    const isUploading = uploadingDocKey === doc.key
                    const canUpload =
                      doc.verificationStatus !== 'verified' &&
                      (!payload.submitted ||
                        doc.verificationStatus === 'rejected' ||
                        doc.verificationStatus === 'reupload_requested' ||
                        doc.verificationStatus === 'not_uploaded')

                    return (
                      <div
                        key={doc.key}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D5E6F2] bg-white p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#082B4C]">
                              {doc.label}{doc.required ? ' *' : ''}
                            </span>
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${st.cls}`}>
                              {st.label}
                            </span>
                          </div>
                          {doc.fileName && (
                            <p className="mt-0.5 text-xs text-[#52677D] truncate">
                              {doc.fileName}
                              {doc.sizeBytes ? ` (${Math.round(doc.sizeBytes / 1024)} KB)` : ''}
                            </p>
                          )}
                          {doc.rejectionReason && (
                            <p className="mt-1 text-xs text-rose-700">
                              Reason: {doc.rejectionReason}
                              {doc.correctionInstructions ? ` — ${doc.correctionInstructions}` : ''}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {(doc.hasFile || doc.fileUrl) && (
                            <a
                              href={`${API_BASE_URL}/public/application/${encodeURIComponent(token)}/documents/${encodeURIComponent(doc.key)}/download`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg border border-[#C9DFEE] px-2.5 py-1.5 text-xs font-medium text-[#082B4C] hover:border-[#008C95]"
                            >
                              View
                            </a>
                          )}
                          {canUpload && (
                            <label className="cursor-pointer">
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                className="hidden"
                                disabled={isUploading}
                                onChange={(e) => {
                                  void handleUploadDocument(doc, e.target.files?.[0])
                                  e.target.value = ''
                                }}
                              />
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#008C95] bg-[#008C95]/10 px-3 py-1.5 text-xs font-semibold text-[#008C95] hover:bg-[#008C95]/20">
                                <Upload className="h-3.5 w-3.5" />
                                {isUploading
                                  ? 'Uploading…'
                                  : doc.hasFile || doc.fileUrl
                                    ? 'Replace'
                                    : 'Upload'}
                              </span>
                            </label>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {!payload.submitted && (
              <>
                <div className="space-y-2.5 rounded-xl border border-[#D5E6F2] bg-[#EDF6FA]/50 p-4 text-sm text-[#082B4C]">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-[#008C95]"
                      checked={accurateInfo}
                      onChange={(e) => setAccurateInfo(e.target.checked)}
                    />
                    <span>I confirm that all information and uploaded documents are accurate and authentic.</span>
                  </label>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-[#008C95]"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                    />
                    <span>I accept the admission terms, verification guidelines, and data privacy policy.</span>
                  </label>
                </div>

                {status && (
                  <p
                    role="alert"
                    className={`rounded-xl px-3.5 py-2.5 text-sm ${
                      status.type === 'ok'
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    {status.message}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={savingDraft || submitting}
                    onClick={() => void handleSaveDraft()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#C9DFEE] bg-white px-4 py-2.5 text-sm font-semibold text-[#082B4C] hover:border-[#008C95] disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    {savingDraft ? 'Saving…' : 'Save Draft'}
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmit || submitting || savingDraft}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#061D35] via-[#082B4C] to-[#008C95] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Submitting…' : 'Submit Application'}
                  </button>
                </div>
              </>
            )}

            {payload.submitted && status && (
              <p
                role="alert"
                className={`rounded-xl px-3.5 py-2.5 text-sm ${
                  status.type === 'ok'
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border border-rose-200 bg-rose-50 text-rose-700'
                }`}
              >
                {status.message}
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  )
}
