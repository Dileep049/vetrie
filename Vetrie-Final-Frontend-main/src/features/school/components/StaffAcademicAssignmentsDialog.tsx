import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Calendar, Check, GraduationCap, Layers, Plus, ShieldCheck } from 'lucide-react'
import type { StaffMember } from '../types/staff'
import type { AcademicYear, Subject } from '@/features/setup/types'
import { useResource } from '@/features/setup/hooks/useSetupData'
import {
  useSchoolClasses,
  useStaffAcademicAssignmentsMutation,
} from '../hooks/useSchool'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from '@/components/ui'
import { cn } from '@/utils/cn'

interface StaffAcademicAssignmentsDialogProps {
  open: boolean
  staff: StaffMember | null
  onClose: () => void
  onSaved?: () => void
}

export function StaffAcademicAssignmentsDialog({
  open,
  staff,
  onClose,
  onSaved,
}: StaffAcademicAssignmentsDialogProps) {
  const { data: subjects = [] } = useResource<Subject>('subjects')
  const { data: academicYears = [] } = useResource<AcademicYear>('years')
  const { data: classesData } = useSchoolClasses({ limit: 100, status: 'active' })
  const mutation = useStaffAcademicAssignmentsMutation()

  const classes = useMemo(() => classesData?.data ?? [], [classesData?.data])

  const [teachingSubjects, setTeachingSubjects] = useState<string[]>([])
  const [eligibleGrades, setEligibleGrades] = useState<string[]>([])
  const [eligibleSections, setEligibleSections] = useState<string[]>([])
  const [selectedYears, setSelectedYears] = useState<string[]>([])
  const [classTeacherEligible, setClassTeacherEligible] = useState(false)
  const [coordinatorEligible, setCoordinatorEligible] = useState(false)
  const [lmsInstructorEligible, setLmsInstructorEligible] = useState(false)
  const [substituteEligible, setSubstituteEligible] = useState(false)
  const [campus, setCampus] = useState('')
  const [customSubject, setCustomSubject] = useState('')
  const [customSection, setCustomSection] = useState('')

  useEffect(() => {
    if (!staff) return
    setTeachingSubjects(staff.teachingSubjects ?? [])
    setEligibleGrades(staff.eligibleGrades ?? [])
    setEligibleSections(staff.eligibleSections ?? [])
    setSelectedYears(staff.academicYears ?? [])
    setClassTeacherEligible(Boolean(staff.classTeacherEligible))
    setCoordinatorEligible(Boolean(staff.coordinatorEligible))
    setLmsInstructorEligible(Boolean(staff.lmsInstructorEligible))
    setSubstituteEligible(Boolean(staff.substituteEligible))
    setCampus(staff.campus ?? '')
  }, [staff, open])

  const allSubjectNames = useMemo(() => {
    const names = new Set<string>(teachingSubjects)
    for (const s of subjects) {
      if (s.name?.trim()) names.add(s.name.trim())
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b))
  }, [subjects, teachingSubjects])

  const allGradeOptions = useMemo(() => {
    const labels = new Set<string>(eligibleGrades)
    for (const c of classes) {
      if (c.gradeLabel?.trim()) labels.add(c.gradeLabel.trim())
    }
    return Array.from(labels)
  }, [classes, eligibleGrades])

  const allSectionOptions = useMemo(() => {
    const secs = new Set<string>(eligibleSections)
    for (const c of classes) {
      for (const s of c.sections ?? []) {
        if (s.name?.trim()) secs.add(s.name.trim())
      }
    }
    return Array.from(secs).sort((a, b) => a.localeCompare(b))
  }, [classes, eligibleSections])

  const allYearOptions = useMemo(() => {
    const yrs = new Set<string>(selectedYears)
    for (const y of academicYears) {
      if (y.label?.trim()) yrs.add(y.label.trim())
    }
    return Array.from(yrs)
  }, [academicYears, selectedYears])

  const toggleItem = (list: string[], setter: (v: string[]) => void, item: string) => {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item])
  }

  const addCustomSubject = () => {
    const val = customSubject.trim()
    if (!val) return
    if (!teachingSubjects.includes(val)) setTeachingSubjects([...teachingSubjects, val])
    setCustomSubject('')
  }

  const addCustomSection = () => {
    const val = customSection.trim()
    if (!val) return
    if (!eligibleSections.includes(val)) setEligibleSections([...eligibleSections, val])
    setCustomSection('')
  }

  const handleSave = () => {
    if (!staff) return
    const academicRoles: string[] = []
    if (teachingSubjects.length > 0) academicRoles.push('subject_teacher')
    if (classTeacherEligible) academicRoles.push('class_teacher')
    if (coordinatorEligible) academicRoles.push('coordinator')
    if (lmsInstructorEligible) academicRoles.push('lms_instructor')
    if (substituteEligible) academicRoles.push('substitute')

    mutation.mutate(
      {
        id: staff.id,
        data: {
          teachingSubjects,
          eligibleGrades,
          eligibleSections,
          academicYears: selectedYears,
          academicRoles,
          classTeacherEligible,
          coordinatorEligible,
          lmsInstructorEligible,
          substituteEligible,
          campus: campus.trim(),
        },
      },
      {
        onSuccess: () => {
          onSaved?.()
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader icon={<GraduationCap className="h-5 w-5" />}>
          <DialogTitle>Academic Assignments &amp; Eligibility</DialogTitle>
          <DialogDescription>
            {staff
              ? `Configure subjects, grades, sections, and academic roles for ${staff.firstName} ${staff.lastName} (${staff.employeeId}).`
              : 'Configure staff academic eligibility.'}
          </DialogDescription>
        </DialogHeader>

        {staff && (
          <div className="space-y-5 py-1">
            {/* Staff Header Summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3.5 py-2.5 text-sm">
              <div>
                <p className="font-semibold text-[var(--color-foreground)]">
                  {staff.firstName} {staff.lastName}
                </p>
                <p className="text-xs text-[var(--color-muted)]">
                  {staff.employeeId} · {staff.designation} · {staff.department}
                </p>
              </div>
              <Badge variant={staff.status === 'active' ? 'success' : 'secondary'}>
                {staff.status}
              </Badge>
            </div>

            {/* Teaching Subjects */}
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-foreground)]">
                <BookOpen className="h-3.5 w-3.5 text-[#008C95]" />
                Registered Teaching Subjects
              </label>
              <div className="flex flex-wrap gap-1.5">
                {allSubjectNames.map((sub) => {
                  const active = teachingSubjects.includes(sub)
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => toggleItem(teachingSubjects, setTeachingSubjects, sub)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        active
                          ? 'border-[#008C95] bg-[#008C95]/10 text-[#082B4C]'
                          : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted)] hover:border-[#008C95]/50',
                      )}
                    >
                      {active && <Check className="h-3 w-3 text-[#008C95]" />}
                      {sub}
                    </button>
                  )
                })}
                {allSubjectNames.length === 0 && (
                  <p className="text-xs text-[var(--color-muted)]">No subjects in School Setup yet. Add below.</p>
                )}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Input
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomSubject() } }}
                  placeholder="Add custom subject name..."
                  className="h-8 text-xs"
                />
                <Button type="button" size="sm" variant="outline" onClick={addCustomSubject}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add
                </Button>
              </div>
            </div>

            {/* Eligible Grades / Classes */}
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-foreground)]">
                <Layers className="h-3.5 w-3.5 text-[#008C95]" />
                Eligible Grades / Classes
              </label>
              <p className="text-[11px] text-[var(--color-muted)]">
                Leave empty if teacher is eligible across all configured grades.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {allGradeOptions.map((grade) => {
                  const active = eligibleGrades.includes(grade)
                  return (
                    <button
                      key={grade}
                      type="button"
                      onClick={() => toggleItem(eligibleGrades, setEligibleGrades, grade)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                        active
                          ? 'border-[#008C95] bg-[#008C95]/10 text-[#082B4C]'
                          : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted)] hover:border-[#008C95]/50',
                      )}
                    >
                      {active && <Check className="h-3 w-3 text-[#008C95]" />}
                      {grade}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Eligible Sections & Academic Years */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-[var(--color-foreground)] block">
                  Eligible Sections (Optional)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {allSectionOptions.map((sec) => {
                    const active = eligibleSections.includes(sec)
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => toggleItem(eligibleSections, setEligibleSections, sec)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium',
                          active
                            ? 'border-[#008C95] bg-[#008C95]/10 text-[#082B4C]'
                            : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted)]',
                        )}
                      >
                        {sec}
                      </button>
                    )
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    value={customSection}
                    onChange={(e) => setCustomSection(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomSection() } }}
                    placeholder="Section e.g. A"
                    className="h-8 text-xs"
                  />
                  <Button type="button" size="sm" variant="outline" onClick={addCustomSection}>
                    Add
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-foreground)]">
                  <Calendar className="h-3.5 w-3.5 text-[#008C95]" />
                  Academic Years Applicable
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {allYearOptions.map((yr) => {
                    const active = selectedYears.includes(yr)
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => toggleItem(selectedYears, setSelectedYears, yr)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium',
                          active
                            ? 'border-[#008C95] bg-[#008C95]/10 text-[#082B4C]'
                            : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted)]',
                        )}
                      >
                        {active && <Check className="h-3 w-3 text-[#008C95]" />}
                        {yr}
                      </button>
                    )
                  })}
                </div>
                <Input
                  label="Campus / Branch"
                  value={campus}
                  onChange={(e) => setCampus(e.target.value)}
                  placeholder="e.g. Main Campus"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Eligibility Switches */}
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-foreground)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#008C95]" />
                Assignment Eligibility Roles
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    label: 'Class Teacher Eligible',
                    desc: 'Appears in Section Class Teacher allocation dropdowns',
                    checked: classTeacherEligible,
                    onChange: setClassTeacherEligible,
                  },
                  {
                    label: 'Coordinator Eligible',
                    desc: 'Appears in Academic / Grade Coordinator dropdowns',
                    checked: coordinatorEligible,
                    onChange: setCoordinatorEligible,
                  },
                  {
                    label: 'LMS Instructor Eligible',
                    desc: 'Appears in LMS Course Creation Instructor dropdowns',
                    checked: lmsInstructorEligible,
                    onChange: setLmsInstructorEligible,
                  },
                  {
                    label: 'Substitute Teacher Eligible',
                    desc: 'Eligible for Timetable substitute cover assignments',
                    checked: substituteEligible,
                    onChange: setSubstituteEligible,
                  },
                ].map((item) => (
                  <label
                    key={item.label}
                    className={cn(
                      'flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors',
                      item.checked
                        ? 'border-[#008C95] bg-[#008C95]/5'
                        : 'border-[var(--color-border)] bg-[var(--color-card)]',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.onChange(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#008C95] focus:ring-[#008C95]"
                    />
                    <div className="text-xs">
                      <p className="font-semibold text-[var(--color-foreground)]">{item.label}</p>
                      <p className="text-[var(--color-muted)]">{item.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" isLoading={mutation.isPending} onClick={handleSave}>
            Save Academic Assignments
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
