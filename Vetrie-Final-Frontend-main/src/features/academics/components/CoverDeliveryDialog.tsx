import { useEffect, useState } from 'react'
import { useSubstitutionMutations } from '../hooks/useAcademics'
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Textarea,
} from '@/components/ui'

interface CoverDeliveryDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  substitutionRequestId: string | null
  title?: string
  subtitle?: string
  initialValues?: {
    conducted?: boolean
    topicsCovered?: string
    homeworkAssigned?: string
    notes?: string
  }
}

export function CoverDeliveryDialog({
  open,
  onOpenChange,
  substitutionRequestId,
  title = 'Log Lesson Delivery',
  subtitle,
  initialValues,
}: CoverDeliveryDialogProps) {
  const [conducted, setConducted] = useState(true)
  const [topicsCovered, setTopicsCovered] = useState('')
  const [homeworkAssigned, setHomeworkAssigned] = useState('')
  const [notes, setNotes] = useState('')
  const { recordDelivery } = useSubstitutionMutations()

  useEffect(() => {
    if (!open) return
    setConducted(initialValues?.conducted ?? true)
    setTopicsCovered(initialValues?.topicsCovered ?? '')
    setHomeworkAssigned(initialValues?.homeworkAssigned ?? '')
    setNotes(initialValues?.notes ?? '')
  }, [open, initialValues])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!substitutionRequestId) return
    recordDelivery.mutate(
      {
        id: substitutionRequestId,
        data: {
          conducted,
          topicsCovered: topicsCovered.trim() || undefined,
          homeworkAssigned: homeworkAssigned.trim() || undefined,
          notes: notes.trim() || undefined,
        },
      },
      { onSuccess: () => onOpenChange(false) },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {subtitle && <DialogDescription>{subtitle}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Checkbox
            label="Lesson was conducted"
            checked={conducted}
            onCheckedChange={(v) => setConducted(Boolean(v))}
          />
          <Input
            label="Topics Covered"
            placeholder="e.g. Quadratic equations — Exercise 4.2"
            value={topicsCovered}
            onChange={(e) => setTopicsCovered(e.target.value)}
          />
          <Input
            label="Homework Assigned"
            placeholder="e.g. Complete Q1–Q5 on page 74"
            value={homeworkAssigned}
            onChange={(e) => setHomeworkAssigned(e.target.value)}
          />
          <Textarea
            label="Handover Notes"
            placeholder="Optional notes for the regular subject teacher..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={recordDelivery.isPending}>
              Save Delivery Log
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface CoverDeclineDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  substitutionRequestId: string | null
  subtitle?: string
}

export function CoverDeclineDialog({
  open,
  onOpenChange,
  substitutionRequestId,
  subtitle,
}: CoverDeclineDialogProps) {
  const [reason, setReason] = useState('')
  const { acknowledge } = useSubstitutionMutations()

  useEffect(() => {
    if (open) setReason('')
  }, [open])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!substitutionRequestId) return
    acknowledge.mutate(
      { id: substitutionRequestId, action: 'decline', reason: reason.trim() || undefined },
      { onSuccess: () => onOpenChange(false) },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Decline Substitution Cover</DialogTitle>
          {subtitle && <DialogDescription>{subtitle}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Textarea
            label="Reason for declining"
            placeholder="e.g. Concurrent lab preparation or parent meeting"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" isLoading={acknowledge.isPending}>
              Decline &amp; Reopen
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
