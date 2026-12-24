import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  History,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import type {
  Admission,
  AdmissionDocumentRecord,
} from '../types/admission'
import {
  schoolService,
  type ApplicationDocumentsResponse,
} from '../services/schoolService'
import { api } from '@/services/api'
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
  Textarea,
} from '@/components/ui'
import toast from 'react-hot-toast'

interface Props {
  admissionId: string
  onVerified?: (updated: Admission) => void
}

const DOC_STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  not_uploaded: { label: 'Not Uploaded', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  received: { label: 'Received', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  pending_verification: { label: 'Pending Verification', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  verified: { label: 'Verified', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  reupload_requested: { label: 'Re-upload Requested', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  resubmitted: { label: 'Resubmitted', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
}

export function DocumentVerificationPanel({ admissionId, onVerified }: Props) {
  const [data, setData] = useState<ApplicationDocumentsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [manualChecked, setManualChecked] = useState(false)
  const [finalRemarks, setFinalRemarks] = useState('')
  const [confirmingAll, setConfirmingAll] = useState(false)

  const [rejectTarget, setRejectTarget] = useState<{
    doc: AdmissionDocumentRecord
    mode: 'reject' | 'request_reupload'
  } | null>(null)
  const [reason, setReason] = useState('')
  const [instructions, setInstructions] = useState('')

  const [previewDoc, setPreviewDoc] = useState<{
    doc: AdmissionDocumentRecord
    blobUrl: string
    mime: string
  } | null>(null)

  async function load() {
    setLoading(true)
    try {
      const res = await schoolService.getApplicationDocuments(admissionId)
      setData(res)
      setManualChecked(Boolean(res.documentsVerificationMeta?.allMandatoryVerified))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load documents')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    return () => {
      if (previewDoc?.blobUrl) URL.revokeObjectURL(previewDoc.blobUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admissionId])

  async function fetchAuthorizedFile(doc: AdmissionDocumentRecord, download: boolean) {
    const response = await api.get<Blob>(
      `/school/applications/${admissionId}/documents/${doc.key}/download`,
      {
        params: download ? { download: 1 } : undefined,
        responseType: 'blob',
      },
    )
    const blob = response.data
    const blobUrl = URL.createObjectURL(blob)
    if (download) {
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = doc.fileName || `${doc.key}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000)
    } else {
      if (previewDoc?.blobUrl) URL.revokeObjectURL(previewDoc.blobUrl)
      setPreviewDoc({
        doc,
        blobUrl,
        mime: doc.mimeType || blob.type || 'application/octet-stream',
      })
    }
  }

  async function handleVerifyDoc(doc: AdmissionDocumentRecord) {
    setBusyKey(doc.key)
    try {
      const res = await schoolService.reviewApplicationDocument(admissionId, doc.key, {
        decision: 'verify',
      })
      setData((prev) =>
        prev ? { ...prev, documents: res.documents, counts: res.counts } : prev,
      )
      toast.success(`${doc.label} verified`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleRejectSubmit() {
    if (!rejectTarget) return
    if (!reason.trim()) {
      toast.error('Please enter a reason')
      return
    }
    setBusyKey(rejectTarget.doc.key)
    try {
      const res = await schoolService.reviewApplicationDocument(
        admissionId,
        rejectTarget.doc.key,
        {
          decision: rejectTarget.mode,
          reason: reason.trim(),
          correctionInstructions: instructions.trim() || undefined,
        },
      )
      setData((prev) =>
        prev
          ? {
              ...prev,
              documents: res.documents,
              counts: res.counts,
              verificationStatus: res.verificationStatus || prev.verificationStatus,
            }
          : prev,
      )
      toast.success('Document feedback saved and parent notified')
      setRejectTarget(null)
      setReason('')
      setInstructions('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleConfirmAll() {
    setConfirmingAll(true)
    try {
      const res = await schoolService.confirmDocumentVerification(admissionId, {
        manualReviewConfirmed: manualChecked,
        remarks: finalRemarks.trim() || undefined,
      })
      setData((prev) =>
        prev
          ? {
              ...prev,
              status: res.admission.status,
              verificationStatus: 'verified',
              documents: res.documents,
              counts: res.counts,
            }
          : prev,
      )
      toast.success('Documents Verified — ready for Admission Test')
      onVerified?.(res.admission)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cannot complete verification')
    } finally {
      setConfirmingAll(false)
    }
  }

  if (loading) {
    return <p className="py-6 text-center text-sm text-[#52677D]">Loading document checklist...</p>
  }

  if (!data) return null

  const { counts } = data

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="rounded-xl border bg-white p-3">
          <p className="text-[11px] text-[#52677D]">Required</p>
          <p className="text-lg font-bold text-[#082B4C]">{counts.requiredCount}</p>
        </div>
        <div className="rounded-xl border bg-white p-3">
          <p className="text-[11px] text-[#52677D]">Received</p>
          <p className="text-lg font-bold text-sky-700">{counts.receivedCount}</p>
        </div>
        <div className="rounded-xl border bg-white p-3">
          <p className="text-[11px] text-[#52677D]">Verified</p>
          <p className="text-lg font-bold text-emerald-700">{counts.verifiedCount}</p>
        </div>
        <div className="rounded-xl border bg-white p-3">
          <p className="text-[11px] text-[#52677D]">Pending Verification</p>
          <p className="text-lg font-bold text-amber-700">{counts.pendingVerificationCount}</p>
        </div>
        <div className="rounded-xl border bg-white p-3">
          <p className="text-[11px] text-[#52677D]">Missing</p>
          <p className="text-lg font-bold text-rose-700">{counts.missingCount}</p>
        </div>
      </div>

      <div className="space-y-2.5">
        {data.documents.map((doc) => {
          const st = DOC_STATUS_STYLE[doc.verificationStatus] || DOC_STATUS_STYLE.not_uploaded
          const hasFile = Boolean(doc.fileUrl)
          return (
            <div
              key={doc.key}
              className="rounded-xl border border-[#CBE0EE] bg-white p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <FileCheck2 className="h-4 w-4 text-[#008C95]" />
                    <span className="font-semibold text-sm text-[#082B4C]">
                      {doc.label}
                    </span>
                    {doc.required && (
                      <Badge className="bg-slate-100 text-[#082B4C] border border-slate-200 text-[10px]">
                        Mandatory
                      </Badge>
                    )}
                    <Badge className={`border text-[10px] ${st.cls}`}>{st.label}</Badge>
                  </div>
                  <p className="text-xs text-[#52677D] mt-1">
                    {hasFile
                      ? `${doc.fileName || doc.key}${
                          doc.sizeBytes ? ` (${(doc.sizeBytes / 1024).toFixed(0)} KB)` : ''
                        }${doc.uploadedAt ? ` · Uploaded ${doc.uploadedAt.slice(0, 10)}` : ''}`
                      : 'Waiting for parent upload via application link'}
                  </p>
                  {doc.rejectionReason && (
                    <p className="text-xs text-rose-700 mt-1">
                      Reason: {doc.rejectionReason}
                      {doc.correctionInstructions ? ` — ${doc.correctionInstructions}` : ''}
                    </p>
                  )}
                  {doc.verifiedBy && doc.verificationStatus === 'verified' && (
                    <p className="text-[11px] text-emerald-700 mt-1">
                      Verified by {doc.verifiedBy}
                      {doc.verifiedAt ? ` on ${doc.verifiedAt.slice(0, 10)}` : ''}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {hasFile && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1 text-xs"
                        onClick={() => void fetchAuthorizedFile(doc, false)}
                      >
                        <Eye className="h-3.5 w-3.5" /> Preview
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1 text-xs"
                        onClick={() => void fetchAuthorizedFile(doc, true)}
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </Button>
                    </>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    disabled={!hasFile || doc.verificationStatus === 'verified' || busyKey === doc.key}
                    className="h-8 gap-1 text-xs"
                    onClick={() => void handleVerifyDoc(doc)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                  </Button>
                  {hasFile && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1 text-xs text-rose-700 border-rose-200 hover:bg-rose-50"
                        onClick={() => {
                          setRejectTarget({ doc, mode: 'reject' })
                          setReason('')
                          setInstructions('')
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1 text-xs text-amber-700 border-amber-200 hover:bg-amber-50"
                        onClick={() => {
                          setRejectTarget({ doc, mode: 'request_reupload' })
                          setReason('')
                          setInstructions('')
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Request Re-upload
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {doc.versions && doc.versions.length > 0 && (
                <div className="border-t pt-2 text-[11px] text-[#52677D] flex items-center gap-1.5">
                  <History className="h-3 w-3" />
                  Previous submission(s): {doc.versions.length} archived version(s)
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="rounded-xl border border-[#CBE0EE] bg-[#EDF6FA]/70 p-4 space-y-3">
        {counts.allMandatoryVerified ? (
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            All mandatory documents have been received and verified.
          </div>
        ) : (
          <p className="text-xs font-medium text-[#52677D]">
            Review and verify each mandatory uploaded document before confirming verification.
          </p>
        )}

        <Textarea
          rows={2}
          value={finalRemarks}
          onChange={(e) => setFinalRemarks(e.target.value)}
          placeholder="Verification remarks (optional)..."
        />

        <label className="flex items-center gap-2.5 text-sm font-medium text-[#082B4C] cursor-pointer">
          <Checkbox
            checked={manualChecked}
            onCheckedChange={(v) => setManualChecked(Boolean(v))}
          />
          I have manually reviewed and verified all mandatory documents.
        </label>

        <div className="flex justify-end">
          <Button
            type="button"
            disabled={!counts.allMandatoryVerified || !manualChecked || confirmingAll}
            onClick={() => void handleConfirmAll()}
          >
            {confirmingAll ? 'Confirming...' : 'Confirm Document Verification'}
          </Button>
        </div>
      </div>

      <Dialog open={!!rejectTarget} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {rejectTarget?.mode === 'reject' ? 'Reject Document' : 'Request Document Re-upload'}
            </DialogTitle>
            <DialogDescription>
              {rejectTarget?.doc.label} — provide a clear reason for the parent.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (e.g., Document blurry or cropped)..."
            />
            <Textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Correction instructions (optional)..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button onClick={() => void handleRejectSubmit()}>
              Submit Feedback & Notify Parent
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!previewDoc} onOpenChange={(o) => !o && setPreviewDoc(null)}>
        <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{previewDoc?.doc.label} — Document Preview</DialogTitle>
          </DialogHeader>
          {previewDoc && (
            <div className="rounded-xl border bg-slate-50 p-2 min-h-[360px] flex items-center justify-center">
              {previewDoc.mime.includes('pdf') ? (
                <iframe
                  title={previewDoc.doc.label}
                  src={previewDoc.blobUrl}
                  className="w-full h-[65vh] rounded-lg"
                />
              ) : (
                <img
                  src={previewDoc.blobUrl}
                  alt={previewDoc.doc.label}
                  className="max-h-[65vh] rounded-lg object-contain"
                />
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewDoc(null)}>Close</Button>
            {previewDoc && (
              <Button onClick={() => void fetchAuthorizedFile(previewDoc.doc, true)}>
                Download
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
