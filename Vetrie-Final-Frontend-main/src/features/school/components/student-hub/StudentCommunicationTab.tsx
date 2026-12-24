import { useState } from 'react'
import { useStudentHub } from './hubContext'
import { useStudentMutations } from '../../hooks/useSchool'
import { formatDate } from '@/features/super-admin/utils/formatters'
import { Section } from './shared'
import {
  Button, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export function StudentCommunicationTab() {
  const { studentId, data, canUpdate, readOnly } = useStudentHub()
  const { recordCommunication } = useStudentMutations()
  const [commChannel, setCommChannel] = useState('phone')
  const [commSummary, setCommSummary] = useState('')

  if (!data) return null
  const student = data.student
  const admissionLog = data.admissionContactLog ?? []

  const handleComm = () => {
    if (!commSummary.trim()) return
    recordCommunication.mutate(
      { id: studentId, data: { channel: commChannel, summary: commSummary.trim() } },
      { onSuccess: () => setCommSummary('') },
    )
  }

  return (
    <div className="space-y-6 max-w-3xl">
      {admissionLog.length > 0 && (
        <Section title="Pre-enrollment contact (admission)">
          <div className="space-y-2">
            {admissionLog.map((log, i) => (
              <div key={`adm-${i}`} className="rounded-lg border border-[var(--color-border)] p-2 text-sm">
                <p className="text-xs text-[var(--color-muted)]">
                  {log.channel || 'contact'} · {formatDate(log.date || log.createdAt || '')}
                </p>
                <p>{log.summary || log.note || log.message}</p>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Communication history">
        {(student.communicationHistory?.length ?? 0) === 0 && (
          <p className="text-sm text-[var(--color-muted)]">No communication logged yet.</p>
        )}
        <div className="space-y-2">
          {(student.communicationHistory || []).map((c) => (
            <div key={c.id} className="rounded-lg border border-[var(--color-border)] p-2 text-sm">
              <p className="text-xs text-[var(--color-muted)]">
                {c.channel} · {formatDate(c.date)}{c.recordedBy ? ` · ${c.recordedBy}` : ''}
              </p>
              <p>{c.summary}</p>
            </div>
          ))}
        </div>
        {canUpdate && !readOnly && (
          <div className="pt-4 space-y-2 border-t border-[var(--color-border)]">
            <p className="text-sm font-medium">Log new communication</p>
            <Select value={commChannel} onValueChange={setCommChannel}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="phone">Phone</SelectItem>
                <SelectItem value="email">Email</SelectItem>
                <SelectItem value="sms">SMS</SelectItem>
                <SelectItem value="in_person">In person</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
            <Textarea
              label="Summary"
              value={commSummary}
              onChange={(e) => setCommSummary(e.target.value)}
              placeholder="Call outcome, meeting notes…"
            />
            <Button
              size="sm"
              disabled={recordCommunication.isPending || !commSummary.trim()}
              onClick={handleComm}
            >
              Log communication
            </Button>
          </div>
        )}
      </Section>
    </div>
  )
}
