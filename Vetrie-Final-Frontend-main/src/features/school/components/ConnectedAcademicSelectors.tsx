import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, BookOpen, ExternalLink, Search, UserCheck } from 'lucide-react'
import {
  useAcademicMappingSubjects,
  useAcademicMappingTeachers,
} from '../hooks/useSchool'
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'

interface SubjectSelectorProps {
  academicYear?: string
  classId?: string
  className?: string
  sectionId?: string
  sectionName?: string
  value: string
  onChange: (subjectName: string, subjectId?: string) => void
  disabled?: boolean
  label?: string
}

export function ConnectedSubjectSelect({
  academicYear,
  classId,
  className,
  sectionId,
  sectionName,
  value,
  onChange,
  disabled,
  label = 'Subject',
}: SubjectSelectorProps) {
  const [search, setSearch] = useState('')
  const { data, isFetching } = useAcademicMappingSubjects({
    academicYear,
    classId,
    className,
    sectionId,
    sectionName,
    enabled: Boolean(classId || className),
  })

  const subjects = useMemo(() => {
    const list = data?.subjects ?? []
    if (!search.trim()) return list
    const q = search.trim().toLowerCase()
    return list.filter(
      (s) => s.name.toLowerCase().includes(q) || (s.code || '').toLowerCase().includes(q),
    )
  }, [data?.subjects, search])

  return (
    <div className="space-y-1">
      <Select
        value={value || undefined}
        disabled={disabled || (!classId && !className)}
        onValueChange={(val) => {
          const picked = (data?.subjects ?? []).find((s) => s.name === val)
          onChange(val, picked?.id)
        }}
      >
        <SelectTrigger label={label}>
          <SelectValue
            placeholder={
              isFetching
                ? 'Loading configured subjects…'
                : (data?.subjects ?? []).length === 0
                  ? 'No subjects configured for grade'
                  : 'Select configured subject'
            }
          />
        </SelectTrigger>
        <SelectContent>
          <div className="p-1.5 border-b border-[var(--color-border)]">
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-[var(--color-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="Filter subjects..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
          {subjects.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-[var(--color-muted)]">
              <p>No configured subjects match this grade/filter.</p>
              <Link to="/setup" className="text-[var(--color-primary)] underline inline-flex items-center gap-1 mt-1">
                Configure Subjects <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          ) : (
            subjects.map((sub) => (
              <SelectItem key={sub.id} value={sub.name}>
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="h-3.5 w-3.5 text-[#008C95]" />
                  <span>{sub.name}</span>
                  {sub.code && <span className="text-[11px] font-mono text-[var(--color-muted)]">({sub.code})</span>}
                  {sub.requirementType === 'optional' && (
                    <Badge variant="outline" className="text-[10px] py-0">Elective</Badge>
                  )}
                </span>
              </SelectItem>
            ))
          )}
        </SelectContent>
      </Select>
    </div>
  )
}

interface TeacherSelectorProps {
  subject?: string
  subjectId?: string
  classId?: string
  className?: string
  sectionId?: string
  sectionName?: string
  academicYear?: string
  roleFilter?: 'subject_teacher' | 'class_teacher' | 'coordinator' | 'lms_instructor' | 'substitute'
  value: string
  onChange: (teacherId: string, teacherName: string) => void
  disabled?: boolean
  requireSubject?: boolean
  allowUnassigned?: boolean
  label?: string
  placeholder?: string
}

export function ConnectedTeacherSelect({
  subject,
  subjectId,
  classId,
  className,
  sectionId,
  sectionName,
  academicYear,
  roleFilter = 'subject_teacher',
  value,
  onChange,
  disabled,
  requireSubject = true,
  allowUnassigned = false,
  label = 'Teacher',
  placeholder,
}: TeacherSelectorProps) {
  const [search, setSearch] = useState('')
  const needsSubject =
    requireSubject && (roleFilter === 'subject_teacher' || roleFilter === 'lms_instructor')
  const blockedNoSubject = needsSubject && !subject?.trim()

  const { data, isFetching } = useAcademicMappingTeachers({
    subject,
    subjectId,
    classId,
    className,
    sectionId,
    sectionName,
    academicYear,
    roleFilter,
    enabled: !blockedNoSubject,
  })

  const staff = useMemo(() => {
    const list = data?.staff ?? []
    if (!search.trim()) return list
    const q = search.trim().toLowerCase()
    return list.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.employeeId.toLowerCase().includes(q) ||
        t.specialization.toLowerCase().includes(q),
    )
  }, [data?.staff, search])

  const noEligible = !blockedNoSubject && !isFetching && (data?.staff ?? []).length === 0

  return (
    <div className="space-y-1.5">
      <Select
        value={value || (allowUnassigned ? '__none__' : undefined)}
        disabled={disabled || blockedNoSubject}
        onValueChange={(val) => {
          if (val === '__none__') {
            onChange('', '')
            return
          }
          const found = (data?.staff ?? []).find((t) => t.id === val)
          onChange(val, found?.name || '')
        }}
      >
        <SelectTrigger label={label}>
          <SelectValue
            placeholder={
              blockedNoSubject
                ? 'Select a subject first'
                : isFetching
                  ? 'Loading eligible staff…'
                  : placeholder || (allowUnassigned ? 'Unassigned' : 'Select eligible teacher')
            }
          />
        </SelectTrigger>
        <SelectContent>
          <div className="p-1.5 border-b border-[var(--color-border)]">
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-[var(--color-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="Search name, ID, subject..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
          {allowUnassigned && <SelectItem value="__none__">Unassigned</SelectItem>}
          {staff.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-[var(--color-muted)] space-y-1.5">
              <p>
                {roleFilter === 'coordinator'
                  ? 'No eligible coordinators configured.'
                  : 'No teachers are registered for the selected subject.'}
              </p>
              <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                <Link to="/staff">
                  Configure Staff Assignments
                  <ExternalLink className="h-3 w-3 ml-1" />
                </Link>
              </Button>
            </div>
          ) : (
            staff.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                <span className="inline-flex items-center gap-2">
                  <UserCheck className="h-3.5 w-3.5 text-[#008C95] shrink-0" />
                  <span className="font-medium">{t.name}</span>
                  <span className="text-[11px] font-mono text-[var(--color-muted)]">
                    [{t.employeeId}]
                  </span>
                  {t.specialization && (
                    <span className="text-[11px] text-[#008C95]">— {t.specialization}</span>
                  )}
                </span>
              </SelectItem>
            ))
          )}
        </SelectContent>
      </Select>

      {noEligible && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
          <span className="inline-flex items-center gap-1">
            <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            {roleFilter === 'coordinator'
              ? 'No coordinators configured for this grade.'
              : 'No teachers are registered for the selected subject.'}
          </span>
          <Link to="/staff" className="font-semibold underline shrink-0">
            Configure in Staff
          </Link>
        </div>
      )}
    </div>
  )
}
