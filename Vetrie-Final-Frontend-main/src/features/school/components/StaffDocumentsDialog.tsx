import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import type { StaffDocumentEntry, StaffDocumentKey, StaffInductionTask, StaffMember } from '../types/staff'
import { schoolService } from '../services/schoolService'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Checkbox,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const DOCUMENT_ITEMS: { key: StaffDocumentKey; label: string }[] = [
  { key: 'identityProof', label: 'Identity proof' },
  { key: 'resume', label: 'Resume / CV' },
  { key: 'contract', label: 'Employment contract' },
  { key: 'certificates', label: 'Certificates' },
  { key: 'bankDetails', label: 'Bank details' },
  { key: 'other', label: 'Other' },
]

const STATUS_OPTIONS: NonNullable<StaffDocumentEntry['status']>[] = ['pending', 'received', 'verified']

interface Props {
  open: boolean
  staff: StaffMember | null
  onClose: () => void
  onSaved: (staff: StaffMember) => void
}

export function StaffDocumentsDialog({ open, staff, onClose, onSaved }: Props) {
  const [docs, setDocs] = useState<Record<string, StaffDocumentEntry>>({})
  const [checklist, setChecklist] = useState<StaffInductionTask[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open || !staff) return
    setDocs({ ...(staff.documents || {}) })
    setChecklist(
      (staff.inductionChecklist || []).map((t) => ({
        id: t.id,
        title: t.title,
        done: Boolean(t.done),
      })),
    )
  }, [open, staff])

  const updateDoc = (key: StaffDocumentKey, patch: Partial<StaffDocumentEntry>) => {
    setDocs((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        ...patch,
        verifiedAt: patch.status === 'verified'
          ? new Date().toISOString()
          : patch.status
            ? undefined
            : prev[key]?.verifiedAt,
      },
    }))
  }

  const save = async () => {
    if (!staff) return
    setSaving(true)
    try {
      const updated = await schoolService.updateStaffDocuments(staff.id, {
        documents: docs,
        inductionChecklist: checklist,
      })
      toast.success('Staff documents updated')
      onSaved(updated)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            HR documents{staff ? ` — ${staff.firstName} ${staff.lastName}` : ''}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm text-[var(--color-muted)]">
            Track contracts, ID, and certificates. Mark verification status and optional file URL.
          </p>

          {DOCUMENT_ITEMS.map(({ key, label }) => {
            const entry = docs[key] || { status: 'pending' }
            return (
              <div key={key} className="rounded-lg border border-[var(--color-border)] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">{label}</p>
                  <Select
                    value={entry.status || 'pending'}
                    onValueChange={(v) => updateDoc(key, { status: v as StaffDocumentEntry['status'] })}
                  >
                    <SelectTrigger className="w-32 h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((s) => (
                        <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Input
                  label="File URL (optional)"
                  value={entry.url || ''}
                  onChange={(e) => updateDoc(key, { url: e.target.value })}
                  placeholder="https://…"
                />
                <Input
                  label="Notes"
                  value={entry.notes || ''}
                  onChange={(e) => updateDoc(key, { notes: e.target.value })}
                />
              </div>
            )
          })}

          {checklist.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Induction checklist</p>
              {checklist.map((task, i) => (
                <Checkbox
                  key={task.id}
                  label={task.title}
                  checked={Boolean(task.done)}
                  onCheckedChange={(c) => {
                    setChecklist((prev) => prev.map((t, idx) => (
                      idx === i ? { ...t, done: !!c } : t
                    )))
                  }}
                />
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
