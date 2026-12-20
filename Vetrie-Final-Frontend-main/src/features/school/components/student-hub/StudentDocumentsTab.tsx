import { useState } from 'react'
import toast from 'react-hot-toast'
import type { StudentDocumentEntry, StudentDocumentKey } from '../../types/student'
import { schoolService } from '../../services/schoolService'
import { useStudentHub } from './StudentHubContext'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { IMAGE_INPUT_ACCEPT, readDocumentOrImageAsDataUrl } from '@/utils/fileToDataUrl'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui'
import { cn } from '@/utils/cn'
import { formatDate } from './shared'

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
  const { studentId, data, canUpdate, readOnly, refetch } = useStudentHub()
  const [uploading, setUploading] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadError, setUploadError] = useState<{ key: string; message: string } | null>(null)
  const documents = data?.student.documents ?? {}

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

  return (
    <div className="space-y-4 max-w-3xl">
      <p className="text-sm text-[var(--color-muted)]">
        Track required documents from admission through enrollment. Upload files and mark verification status.
      </p>
      <div className="space-y-3">
        {DOCUMENT_ITEMS.map(({ key, label }) => {
          const entry = documents[key]
          const status = entry?.status ?? 'pending'
          return (
            <div key={key} className="rounded-xl border border-[var(--color-border)] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-sm">{label}</p>
                  <p className={cn(
                    'text-xs capitalize mt-0.5',
                    status === 'verified' ? 'text-green-600' : status === 'received' ? 'text-blue-600' : 'text-[var(--color-muted)]',
                  )}
                  >
                    {status}
                    {entry?.receivedAt ? ` · ${formatDate(entry.receivedAt)}` : ''}
                  </p>
                </div>
                {canUpdate && !readOnly && (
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
                  {!/\.pdf$/i.test(entry.url) && (
                    <img
                      src={resolveUploadUrl(entry.url)}
                      alt={label}
                      className="h-12 w-12 rounded-lg object-cover border border-[var(--color-border)]"
                    />
                  )}
                  <a href={resolveUploadUrl(entry.url)} target="_blank" rel="noreferrer" className="text-sm text-[var(--color-primary)] underline">
                    View uploaded file
                  </a>
                </div>
              )}
              {canUpdate && !readOnly && (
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
