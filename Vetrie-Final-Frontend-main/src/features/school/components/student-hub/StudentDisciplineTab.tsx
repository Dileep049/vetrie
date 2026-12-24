import { useMemo, useState } from 'react'
import { Edit2, Eye, EyeOff, Lock, Shield, Trash2 } from 'lucide-react'
import { useStudentHub } from './hubContext'
import { useStudentMutations } from '../../hooks/useSchool'
import { formatDate } from '@/features/super-admin/utils/formatters'
import { Section } from './shared'
import {
  Badge,
  Button,
  Checkbox,
  ConfirmDialog,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@/components/ui'

const SEVERITY_OPTIONS = ['low', 'medium', 'high'] as const
const DEFAULT_CATEGORIES = [
  'General Conduct',
  'Attendance / Tardiness',
  'Academic Integrity',
  'Bullying / Harassment',
  'Property Damage',
  'Safety Violation',
  'Counselor Referral',
  'Disciplinary Suspension',
  'Parent Warning / Commendation',
]

const CONFIDENTIALITY_LABELS: Record<'standard' | 'restricted' | 'highly_confidential', string> = {
  standard: 'Standard',
  restricted: 'Restricted',
  highly_confidential: 'Highly Confidential',
}

export function StudentDisciplineTab() {
  const { studentId, data, canUpdate, canSection, readOnly } = useStudentHub()
  const { addDiscipline, updateDiscipline, deleteDiscipline } = useStudentMutations()

  const categoryOptions = useMemo(() => {
    const dynamic = (data?.disciplineCategories ?? []).map((c) => c.category).filter(Boolean)
    return dynamic.length > 0 ? dynamic : DEFAULT_CATEGORIES
  }, [data?.disciplineCategories])

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high'>('low')
  const [category, setCategory] = useState(categoryOptions[0] || 'General Conduct')
  const [confidentiality, setConfidentiality] = useState<'standard' | 'restricted' | 'highly_confidential'>('standard')
  const [publishedToParent, setPublishedToParent] = useState(false)
  const [publishedToStudent, setPublishedToStudent] = useState(false)
  const [actionTaken, setActionTaken] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')

  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)

  if (!data) return null

  const canCreate = canUpdate && !readOnly && canSection('discipline', 'create')
  const canEdit = canUpdate && !readOnly && canSection('discipline', 'edit')
  const canDelete = canUpdate && !readOnly && canSection('discipline', 'delete')

  const disciplineEvents = data.timeline.filter((e) => e.type === 'discipline')

  const handleSubmit = () => {
    if (!title.trim()) return
    addDiscipline.mutate(
      {
        id: studentId,
        data: {
          title: title.trim(),
          description: description.trim() || undefined,
          severity,
          category,
          confidentiality,
          publishedToParent,
          publishedToStudent,
          actionTaken: actionTaken.trim() || undefined,
          followUpDate: followUpDate || undefined,
        },
      },
      {
        onSuccess: () => {
          setTitle('')
          setDescription('')
          setActionTaken('')
          setFollowUpDate('')
          setConfidentiality('standard')
          setPublishedToParent(false)
          setPublishedToStudent(false)
        },
      },
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <Section title="Discipline & behaviour incidents">
        {disciplineEvents.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No visible discipline incidents recorded.</p>
        ) : (
          <div className="space-y-3">
            {disciplineEvents.map((e) => {
              const meta = (e.metadata || {}) as Record<string, unknown>
              const sev = String(meta.severity || 'low')
              const cat = String(e.category || meta.category || 'Incident')
              const conf = (e.confidentiality || meta.confidentiality || 'standard') as
                | 'standard'
                | 'restricted'
                | 'highly_confidential'
              const pubParent = Boolean(e.publishedToParent ?? meta.publishedToParent)
              const pubStudent = Boolean(e.publishedToStudent ?? meta.publishedToStudent)
              const isEditing = editingId === e.id

              return (
                <div key={e.id} className="rounded-xl border border-[var(--color-border)] bg-white p-4 text-sm space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-2 items-center">
                      <p className="font-semibold text-[#082B4C]">{e.title}</p>
                      <Badge variant="outline" className="capitalize text-xs">{sev}</Badge>
                      <Badge
                        variant={conf === 'highly_confidential' ? 'danger' : conf === 'restricted' ? 'warning' : 'secondary'}
                        className="text-xs inline-flex items-center gap-1"
                      >
                        <Lock className="h-3 w-3" />
                        {CONFIDENTIALITY_LABELS[conf]}
                      </Badge>
                      {pubParent && <Badge variant="secondary" className="text-[11px]">Parent Visible</Badge>}
                      {pubStudent && <Badge variant="secondary" className="text-[11px]">Student Visible</Badge>}
                    </div>
                    {(canEdit || canDelete) && (
                      <div className="flex items-center gap-1">
                        {canEdit && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingId(isEditing ? null : e.id)}
                            title="Manage visibility & details"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-rose-600"
                            onClick={() => setDeleteTargetId(e.id)}
                            title="Delete incident"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-[var(--color-muted)]">
                    {cat} · {formatDate(e.occurredAt)}
                    {e.recordedBy ? ` · ${e.recordedBy}` : ''}
                  </p>
                  {e.description && <p className="text-[#0B1F3A]">{e.description}</p>}
                  {Boolean(meta.actionTaken) && (
                    <p className="text-xs">
                      <span className="font-medium">Action taken:</span> {String(meta.actionTaken)}
                    </p>
                  )}
                  {Boolean(meta.followUpDate) && (
                    <p className="text-xs text-[var(--color-muted)]">
                      Follow-up: {formatDate(String(meta.followUpDate))}
                    </p>
                  )}

                  {isEditing && canEdit && (
                    <div className="mt-3 pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center gap-3">
                      <div className="w-44">
                        <Select
                          value={conf}
                          onValueChange={(val) =>
                            updateDiscipline.mutate({
                              id: studentId,
                              eventId: e.id,
                              data: { confidentiality: val },
                            })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="standard">Standard</SelectItem>
                            <SelectItem value="restricted">Restricted</SelectItem>
                            <SelectItem value="highly_confidential">Highly Confidential</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateDiscipline.mutate({
                            id: studentId,
                            eventId: e.id,
                            data: { publishedToParent: !pubParent },
                          })
                        }
                      >
                        {pubParent ? <EyeOff className="h-3.5 w-3.5 mr-1" /> : <Eye className="h-3.5 w-3.5 mr-1" />}
                        {pubParent ? 'Hide from Parent' : 'Publish to Parent'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateDiscipline.mutate({
                            id: studentId,
                            eventId: e.id,
                            data: { publishedToStudent: !pubStudent },
                          })
                        }
                      >
                        {pubStudent ? <EyeOff className="h-3.5 w-3.5 mr-1" /> : <Eye className="h-3.5 w-3.5 mr-1" />}
                        {pubStudent ? 'Hide from Student' : 'Publish to Student'}
                      </Button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Section>

      {canCreate && (
        <Section title="Log incident">
          <div className="space-y-4">
            <Input label="Incident title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1.5">Category</label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {categoryOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Severity</label>
                <Select value={severity} onValueChange={(v) => setSeverity(v as 'low' | 'medium' | 'high')}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SEVERITY_OPTIONS.map((s) => (
                      <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Confidentiality</label>
                <Select
                  value={confidentiality}
                  onValueChange={(v) => setConfidentiality(v as 'standard' | 'restricted' | 'highly_confidential')}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="restricted">Restricted</SelectItem>
                    <SelectItem value="highly_confidential">Highly Confidential</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Action taken" value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} />
              <Input label="Follow-up date" type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
            </div>

            <div className="flex flex-wrap items-center gap-5 rounded-xl border border-[var(--color-border)] bg-[#EDF6FA]/50 p-3 text-sm">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                <Shield className="h-4 w-4 text-[#008C95]" />
                Portal Visibility:
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <Checkbox checked={publishedToParent} onCheckedChange={(v) => setPublishedToParent(Boolean(v))} />
                <span>Publish to Parent Portal</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <Checkbox checked={publishedToStudent} onCheckedChange={(v) => setPublishedToStudent(Boolean(v))} />
                <span>Publish to Student Portal</span>
              </label>
            </div>

            <Button
              size="sm"
              disabled={!title.trim() || addDiscipline.isPending}
              onClick={handleSubmit}
              isLoading={addDiscipline.isPending}
            >
              Log discipline incident
            </Button>
          </div>
        </Section>
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onOpenChange={(o) => !o && setDeleteTargetId(null)}
        title="Delete discipline incident?"
        description="This action permanently deletes the discipline incident record."
        variant="destructive"
        confirmLabel="Delete incident"
        isLoading={deleteDiscipline.isPending}
        onConfirm={() => {
          if (!deleteTargetId) return
          deleteDiscipline.mutate(
            { id: studentId, eventId: deleteTargetId },
            { onSuccess: () => setDeleteTargetId(null) },
          )
        }}
      />
    </div>
  )
}
