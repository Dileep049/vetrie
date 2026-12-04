import { useEffect, useMemo, useState } from 'react'
import type { Admission, AdmissionStatus } from '../types/admission'
import { ADMISSION_STATUS_LABELS, normalizeAdmissionStatus } from '../types/admission'
import {
  buildAdmissionRevertPatch,
  getDataRemovedByRevert,
  getRevertConfirmationPhrase,
  getRevertableStages,
} from '../utils/admissionRevert'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Button,
  Input,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'
import { AlertTriangle } from 'lucide-react'

interface RevertStageDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  admission: Admission | null
  isLoading?: boolean
  onConfirm: (patch: Partial<Admission>) => void
}

export function RevertStageDialog({
  open,
  onOpenChange,
  admission,
  isLoading,
  onConfirm,
}: RevertStageDialogProps) {
  const revertableStages = useMemo(
    () => (admission ? getRevertableStages(admission.status) : []),
    [admission],
  )

  const [targetStatus, setTargetStatus] = useState<AdmissionStatus | ''>('')
  const [confirmation, setConfirmation] = useState('')

  useEffect(() => {
    if (!open) {
      setTargetStatus('')
      setConfirmation('')
      return
    }
    if (revertableStages.length > 0) {
      setTargetStatus(revertableStages[0])
    }
  }, [open, revertableStages])

  if (!admission) return null

  const selectedTarget = targetStatus || revertableStages[0]
  const confirmationPhrase = selectedTarget
    ? getRevertConfirmationPhrase(selectedTarget)
    : ''
  const removedData = selectedTarget
    ? getDataRemovedByRevert(admission.status, selectedTarget)
    : []
  const confirmationOk =
    confirmation.trim().toLowerCase() === confirmationPhrase.toLowerCase()

  const handleConfirm = () => {
    if (!selectedTarget || !confirmationOk) return
    const patch = buildAdmissionRevertPatch(admission, selectedTarget)
    onConfirm(patch)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg w-[calc(100%-1.5rem)] max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-[var(--color-danger)]" />
            Revert Application Stage
          </DialogTitle>
          <DialogDescription>
            {admission.applicantFirstName} {admission.applicantLastName}
            {' · '}
            Currently at <strong>{ADMISSION_STATUS_LABELS[normalizeAdmissionStatus(admission.status)]}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-4 text-sm py-1">
          <div>
            <label className="block text-sm font-medium mb-1.5">Revert to stage</label>
            <Select
              value={selectedTarget}
              onValueChange={(v) => {
                setTargetStatus(v as AdmissionStatus)
                setConfirmation('')
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a previous stage" />
              </SelectTrigger>
              <SelectContent>
                {revertableStages.map((stage) => (
                  <SelectItem key={stage} value={stage}>
                    {ADMISSION_STATUS_LABELS[stage]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {removedData.length > 0 && (
            <div className="rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/5 flex flex-col max-h-[min(40vh,12rem)] overflow-hidden">
              <p className="shrink-0 px-3 pt-3 pb-2 font-medium text-[var(--color-danger)]">
                The following recorded data from later stages will be permanently deleted:
              </p>
              <ul className="flex-1 min-h-0 overflow-y-auto overscroll-contain list-disc pl-8 pr-3 space-y-1 text-[var(--color-muted)]">
                {removedData.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <p className="shrink-0 px-3 py-2 border-t border-[var(--color-danger)]/15 text-xs text-[var(--color-muted)]">
                Only data up to{' '}
                <strong>{selectedTarget ? ADMISSION_STATUS_LABELS[selectedTarget] : 'the selected stage'}</strong>{' '}
                will be kept.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-sm text-[var(--color-muted)]">
              Type <strong className="text-[var(--color-foreground)]">{confirmationPhrase}</strong> to confirm:
            </p>
            <Input
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              placeholder={confirmationPhrase}
              autoComplete="off"
            />
          </div>
        </div>

        <DialogFooter className="shrink-0 border-t border-[var(--color-border)] pt-4 mt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            isLoading={isLoading}
            disabled={!selectedTarget || !confirmationOk}
            onClick={handleConfirm}
          >
            Revert Stage
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
