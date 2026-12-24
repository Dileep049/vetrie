import { useState } from 'react'
import toast from 'react-hot-toast'
import { Download, Lock } from 'lucide-react'
import type { StudentDocumentEntry, StudentDocumentKey } from '../../types/student'
import { schoolService } from '../../services/schoolService'
import { useStudentHub } from './hubContext'
import { formatDate } from '@/features/super-admin/utils/formatters'
import { IMAGE_INPUT_ACCEPT, readDocumentOrImageAsDataUrl } from '@/utils/fileToDataUrl'
import { Button, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui'
import { cn } from '@/utils/cn'

const DOCUMENT_ITEMS: { key: StudentDocumentKey; label: string }[] = [
  { key: 'photograph', label: 'Photograph' },
  { key: 'academicRecords', label: 'Academic records' },
  { key: 'transferCertificate', label: 'Transfer certificate' },
  { key: 'identityProof', label: 'Identity proof' },
  { key: 'addressProof', label: 'Address proof' },
  { key: 'birthCertificate', label: 'Birth certificate' },
]

const STATUS_OPTIONS = ['pending', 'received', 'verified'] as const

export function StudentDocumentsTab() {
  const { studentId, data, canUpdate, canSection, readOnly, refetch } = useStudentHub()
  const [uploading, setUploading] = useState<string | null>(null)
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadError, setUploadError] = useState<{ key: string; message: string } | null>(null)
  const documents = data?.student.documents ?? {}

  const canDownload = canSection('documents', 'download')
  const canEditDocs = (canSection('documents', 'edit') || canSection('documents', 'create')) && canUpdate && !readOnly

  const updateStatus = async (key: StudentDocumentKey, status: StudentDocumentEntry['status']) => {
    try {
      await schoolService.updateStudentDocuments(studentId, { [key]: { ...documents[key], status } })
      toast.success('Document status updated')
      refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed')
    }
  }

  const handleUpload = async (key: StudentDocumentKey, file: File) => {
    setUploadError(null)
    setUploading(key)
    setUploadProgress(0)
    try {
      const payload = await readDocumentOrImageAsDataUrl(file)
      if (key === 'photograph' && !payload.isImage) {
        throw new Error('Please select a JPG, JPEG, PNG, or WebP image.')
      }
      await schoolService.uploadStudentDocument(
        studentId,
        {
          documentType: key,
          imageBase64: payload.imageBase64,
          mimeType: payload.mimeType,
        },
        setUploadProgress,
      )
      toast.success('Document uploaded')
      refetch()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed'
      setUploadError({ key, message: msg })
      toast.error(msg)
    } finally {
      setUploading(null)
      setUploadProgress(0)
    }
  }

  const handleProtectedDownload = async (key: StudentDocumentKey) => {
    if (!canDownload) {
      toast.error('You do not have permission to download student documents')
      return
    }
    setDownloadingKey(key)
    try {
      const blob = await schoolService.downloadStudentDocumentBlob(studentId, key)
      const blobUrl = URL.createObjectURL(blob)
      window.open(blobUrl, '_blank', 'noopener,noreferrer')
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Document download denied')
    } finally {
      setDownloadingKey(null)
    }
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <p className="text-sm text-[var(--color-muted)]">
        Track required documents from admission through enrollment. Downloads are authenticated and audited.
      </p>
      <div className="space-y-3">
        {DOCUMENT_ITEMS.map(({ key, label }) => {
          const entry = documents[key]
          const status = entry?.status ?? 'pending'
          return (
            <div key={key} className="rounded-xl border border-[var(--color-border)] bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-sm">{label}</p>
                  <p
                    className={cn(
                      'text-xs capitalize mt-0.5',
                      status === 'verified'
                        ? 'text-green-600'
                        : status === 'received'
                          ? 'text-blue-600'
                          : 'text-[var(--color-muted)]',
                    )}
                  >
                    {status}
                    {entry?.receivedAt ? ` · ${formatDate(entry.receivedAt)}` : ''}
                  </p>
                </div>
                {canEditDocs && (
                  <Select value={status} onValueChange={(v) => updateStatus(key, v as StudentDocumentEntry['status'])}>
                    <SelectTrigger className="w-32 h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {entry?.url && (
                <div className="flex items-center gap-3">
                  {canDownload ? (
                    <Button
                      size="sm"
                      variant="outline"
                      isLoading={downloadingKey === key}
                      onClick={() => handleProtectedDownload(key)}
                    >
                      <Download className="h-3.5 w-3.5 mr-1.5" />
                      Download / View File
                    </Button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
                      <Lock className="h-3.5 w-3.5" />
                      Download restricted by role policy
                    </span>
                  )}
                </div>
              )}

              {canEditDocs && (
                <div className="space-y-1.5">
                  <input
                    type="file"
                    accept={key === 'photograph' ? IMAGE_INPUT_ACCEPT : `${IMAGE_INPUT_ACCEPT},.pdf,application/pdf`}
                    className="text-sm"
                    disabled={uploading === key}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleUpload(key, file)
                      e.target.value = ''
                    }}
                  />
                  {uploading === key && (
                    <div className="space-y-1 max-w-xs">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-border)]">
                        <div
                          className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-150"
                          style={{ width: `${Math.max(uploadProgress, 12)}%` }}
                        />
                      </div>
                      <p className="text-xs text-[var(--color-muted)]">
                        Uploading {uploadProgress > 0 ? `${uploadProgress}%` : '…'}
                      </p>
                    </div>
                  )}
                  {uploadError?.key === key && (
                    <p role="alert" className="text-xs font-medium text-rose-600">{uploadError.message}</p>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
