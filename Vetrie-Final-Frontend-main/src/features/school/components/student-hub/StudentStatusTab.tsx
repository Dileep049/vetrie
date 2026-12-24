import { useState } from 'react'
import { useStudentHub } from './hubContext'
import { useStudentStatus, useStudentStatusMutations } from '../../hooks/useSchool'
import { StudentStatusBadge } from '../StatusBadges'
import {
  STUDENT_STATUS_ACTION_LABELS,
  type StudentStatusAction,
} from '../../types/student'
import { formatDate } from '@/features/super-admin/utils/formatters'
import { Section, Field } from './shared'
import {
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const ACTIVE_ACTIONS: StudentStatusAction[] = [
  'transfer',
  'campus_transfer',
  'withdrawal',
  'dropout',
  'graduation',
]

const INACTIVE_ACTIONS: StudentStatusAction[] = ['reactivate']

export function StudentStatusTab() {
  const { studentId, canUpdate, readOnly } = useStudentHub()
  const { data: status, isLoading, isError, refetch } = useStudentStatus(studentId)
  const { applyAction } = useStudentStatusMutations()

  const [action, setAction] = useState<StudentStatusAction>('campus_transfer')
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10))
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')
  const [destinationSchool, setDestinationSchool] = useState('')
  const [destinationClass, setDestinationClass] = useState('')
  const [toCampus, setToCampus] = useState('')
  const [toClass, setToClass] = useState('')
  const [toSection, setToSection] = useState('')
  const [toBatch, setToBatch] = useState('')

  const canManage = Boolean(status?.canManageStatus && canUpdate && !readOnly)

  if (isLoading) {
    return <p className="text-sm text-[var(--color-muted)]">Loading status…</p>
  }

  if (isError || !status) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-[var(--color-danger)]">Failed to load student status.</p>
        <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
      </div>
    )
  }

  const availableActions = status.currentStatus === 'active'
    ? ACTIVE_ACTIONS
    : INACTIVE_ACTIONS

  const resetForm = () => {
    setReason('')
    setNotes('')
    setDestinationSchool('')
    setDestinationClass('')
    setToCampus('')
    setToClass('')
    setToSection('')
    setToBatch('')
  }

  const handleSubmit = () => {
    applyAction.mutate({
      id: studentId,
      data: {
        action,
        effectiveDate,
        reason: reason.trim() || undefined,
        notes: notes.trim() || undefined,
        destinationSchool: action === 'transfer' ? destinationSchool.trim() : undefined,
        destinationClass: action === 'transfer' ? destinationClass.trim() || undefined : undefined,
        toCampus: action === 'campus_transfer' ? toCampus.trim() : undefined,
        toClass: action === 'campus_transfer' ? toClass.trim() : undefined,
        toSection: action === 'campus_transfer' ? toSection.trim() : undefined,
        toBatch: action === 'campus_transfer' ? toBatch.trim() || undefined : undefined,
      },
    }, { onSuccess: resetForm })
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <Section title="Current status">
        <div className="flex flex-wrap items-center gap-3">
          <StudentStatusBadge status={status.currentStatus} />
          <span className="text-sm text-[var(--color-muted)]">
            Class {status.class}-{status.section}
            {status.campus ? ` · Campus ${status.campus}` : ''}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
          <Field label="Transfer date" value={status.transferDate ? formatDate(status.transferDate) : '—'} />
          <Field label="Withdrawal date" value={status.withdrawalDate ? formatDate(status.withdrawalDate) : '—'} />
          <Field label="Dropout date" value={status.dropoutDate ? formatDate(status.dropoutDate) : '—'} />
          <Field label="Graduation date" value={status.graduationDate ? formatDate(status.graduationDate) : '—'} />
        </div>
        <p className="text-xs text-[var(--color-muted)] mt-3">
          Student records are never deleted when a student leaves — attendance, results, documents, and history remain available.
        </p>
      </Section>

      <Section title="Status history">
        {status.history.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No status changes recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {status.history.map((entry) => (
              <div key={entry.id} className="rounded-lg border border-[var(--color-border)] p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{STUDENT_STATUS_ACTION_LABELS[entry.action]}</p>
                  <span className="text-xs text-[var(--color-muted)] capitalize">
                    {entry.fromStatus} → {entry.toStatus}
                  </span>
                </div>
                <p className="text-xs text-[var(--color-muted)] mt-0.5">
                  {formatDate(entry.effectiveDate)}
                  {entry.recordedBy ? ` · ${entry.recordedBy}` : ''}
                </p>
                {entry.reason && <p className="mt-1">{entry.reason}</p>}
                {entry.notes && <p className="text-xs text-[var(--color-muted)] mt-1">{entry.notes}</p>}
                {entry.metadata?.destinationSchool ? (
                  <p className="text-xs mt-1">Destination: {String(entry.metadata.destinationSchool)}</p>
                ) : null}
                {entry.metadata?.toCampus ? (
                  <p className="text-xs mt-1">
                    Campus: {String(entry.metadata.fromCampus || '—')} → {String(entry.metadata.toCampus)}
                    {entry.metadata.toClass ? ` · Class ${String(entry.metadata.toClass)}-${String(entry.metadata.toSection)}` : ''}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Section>

      {canManage && (
        <Section title="Record status change">
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Action</label>
              <Select value={action} onValueChange={(v) => setAction(v as StudentStatusAction)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {availableActions.map((a) => (
                    <SelectItem key={a} value={a}>{STUDENT_STATUS_ACTION_LABELS[a]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Input
              label="Effective date"
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              required
            />
            <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />

            {action === 'transfer' && (
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Destination school"
                  value={destinationSchool}
                  onChange={(e) => setDestinationSchool(e.target.value)}
                  required
                />
                <Input
                  label="Destination class (optional)"
                  value={destinationClass}
                  onChange={(e) => setDestinationClass(e.target.value)}
                />
              </div>
            )}

            {action === 'campus_transfer' && (
              <div className="grid grid-cols-2 gap-3">
                <Input label="To campus" value={toCampus} onChange={(e) => setToCampus(e.target.value)} required />
                <Input label="To class" value={toClass} onChange={(e) => setToClass(e.target.value)} required />
                <Input label="To section" value={toSection} onChange={(e) => setToSection(e.target.value)} required />
                <Input label="Batch (optional)" value={toBatch} onChange={(e) => setToBatch(e.target.value)} />
              </div>
            )}

            <Button
              size="sm"
              onClick={handleSubmit}
              isLoading={applyAction.isPending}
              variant={action === 'reactivate' ? 'outline' : 'default'}
            >
              Confirm {STUDENT_STATUS_ACTION_LABELS[action].toLowerCase()}
            </Button>
          </div>
        </Section>
      )}

      {readOnly && (
        <p className="text-sm text-[var(--color-muted)]">Status changes can only be recorded by authorized staff.</p>
      )}
    </div>
  )
}
