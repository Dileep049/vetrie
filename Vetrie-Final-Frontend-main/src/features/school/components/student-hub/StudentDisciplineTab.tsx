import { useState } from 'react'
import { useStudentHub } from './StudentHubContext'
import { useStudentMutations } from '../../hooks/useSchool'
import { Section, formatDate } from './shared'
import {
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const SEVERITY_OPTIONS = ['low', 'medium', 'high'] as const
const CATEGORY_OPTIONS = [
  'Classroom disruption',
  'Bullying',
  'Uniform violation',
  'Late arrival',
  'Academic dishonesty',
  'Other',
]

export function StudentDisciplineTab() {
  const { studentId, data, canUpdate, readOnly } = useStudentHub()
  const { addTimeline } = useStudentMutations()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState<string>('low')
  const [category, setCategory] = useState('Classroom disruption')
  const [actionTaken, setActionTaken] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')

  if (!data) return null

  const disciplineEvents = data.timeline.filter((e) => e.type === 'discipline')

  const handleSubmit = () => {
    if (!title.trim()) return
    addTimeline.mutate({
      id: studentId,
      data: {
        type: 'discipline',
        title: title.trim(),
        description: description.trim() || undefined,
        occurredAt: new Date().toISOString(),
        metadata: {
          severity,
          category,
          actionTaken: actionTaken.trim() || undefined,
          followUpDate: followUpDate || undefined,
        },
      },
    }, {
      onSuccess: () => {
        setTitle('')
        setDescription('')
        setActionTaken('')
        setFollowUpDate('')
      },
    })
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <Section title="Discipline & behaviour incidents">
        {disciplineEvents.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No discipline incidents recorded.</p>
        ) : (
          <div className="space-y-2">
            {disciplineEvents.map((e) => {
              const meta = e.metadata as Record<string, string> | undefined
              return (
                <div key={e.id} className="rounded-lg border border-[var(--color-border)] p-3 text-sm">
                  <div className="flex flex-wrap gap-2 items-center">
                    <p className="font-medium">{e.title}</p>
                    {meta?.severity && (
                      <span className="text-xs uppercase px-2 py-0.5 rounded-full bg-[var(--color-muted)]/20 capitalize">
                        {meta.severity}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--color-muted)] mt-1">
                    {meta?.category || 'Incident'} · {formatDate(e.occurredAt)}
                    {e.recordedBy ? ` · ${e.recordedBy}` : ''}
                  </p>
                  {e.description && <p className="mt-2">{e.description}</p>}
                  {meta?.actionTaken && (
                    <p className="mt-1 text-xs"><span className="font-medium">Action:</span> {meta.actionTaken}</p>
                  )}
                  {meta?.followUpDate && (
                    <p className="text-xs text-[var(--color-muted)]">Follow-up: {formatDate(meta.followUpDate)}</p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Section>

      {canUpdate && !readOnly && (
        <Section title="Log incident">
          <div className="space-y-3">
            <Input label="Incident title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1.5">Severity</label>
                <Select value={severity} onValueChange={setSeverity}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SEVERITY_OPTIONS.map((s) => (
                      <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Category</label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
            <Input label="Action taken" value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} />
            <Input label="Follow-up date" type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
            <Button
              size="sm"
              disabled={!title.trim() || addTimeline.isPending}
              onClick={handleSubmit}
              isLoading={addTimeline.isPending}
            >
              Log discipline incident
            </Button>
          </div>
        </Section>
      )}
    </div>
  )
}
