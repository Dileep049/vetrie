import { useState } from 'react'
import toast from 'react-hot-toast'
import type { StudentDocumentEntry, StudentDocumentKey } from '../../types/student'
import { schoolService } from '../../services/schoolService'
import { useStudentHub } from './StudentHubContext'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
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
    setUploading(key)
    try {
      const reader = new FileReader()
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      await schoolService.uploadStudentDocument(studentId, {
        documentType: key,
        imageBase64: base64,
        mimeType: file.type,
      })
      toast.success('Document uploaded')
      refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(null)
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
                <a href={resolveUploadUrl(entry.url)} target="_blank" rel="noreferrer" className="text-sm text-[var(--color-primary)] underline">
                  View uploaded file
                </a>
              )}
              {canUpdate && !readOnly && (
                <div>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="text-sm"
                    disabled={uploading === key}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleUpload(key, file)
                      e.target.value = ''
                    }}
                  />
                  {uploading === key && <p className="text-xs text-[var(--color-muted)] mt-1">Uploading…</p>}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
