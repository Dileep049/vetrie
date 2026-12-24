import { useQueryClient } from '@tanstack/react-query'
import { FileCheck2 } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'
import type { Admission } from '../types/admission'
import { DocumentVerificationPanel } from './DocumentVerificationPanel'

interface DocumentVerificationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  admission: Admission | null
  onVerified: (updated: Admission) => void
}

export function DocumentVerificationDialog({
  open,
  onOpenChange,
  admission,
  onVerified,
}: DocumentVerificationDialogProps) {
  const qc = useQueryClient()
  if (!admission) return null

  const applicantName = `${admission.applicantFirstName} ${admission.applicantLastName}`.trim()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-[#008C95]" />
            Document Verification — {applicantName}
          </DialogTitle>
          <DialogDescription>
            Review uploaded documents, preview files, verify or request re-upload, and confirm completion to advance to Documents Verified.
          </DialogDescription>
        </DialogHeader>

        <DocumentVerificationPanel
          admissionId={admission.id}
          onVerified={(updated) => {
            void qc.invalidateQueries({ queryKey: ['school', 'admissions'] })
            onVerified(updated)
            onOpenChange(false)
          }}
        />

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
