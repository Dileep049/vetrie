import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  History,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useTimetableGrid } from '@/features/academics/hooks/useAcademics'
import { useTenantScope } from '../../hooks/useTenantScope'
import {
  useStudentEnrollmentHistory,
  useStudentEnrollmentOptions,
  useStudentMutations,
} from '../../hooks/useSchool'
import { useStudentHub } from './hubContext'
import { formatDate } from '@/features/super-admin/utils/formatters'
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
  UserAvatar,
} from '@/components/ui'
import { cn } from '@/utils/cn'
import type { EnrollmentSubjectOption } from '../../types/student'

function toggleValue(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

export function StudentEnrollmentTab() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const { studentId, data, canUpdate, canSection, readOnly } = useStudentHub()
  const { enrollAcademics } = useStudentMutations()
  const student = data?.student
  const academics = data?.academics

  const [program, setProgram] = useState('')
  const [academicYear, setAcademicYear] = useState('')
  const [semester, setSemester] = useState('')
  const [className, setClassName] = useState('')
  const [section, setSection] = useState('')
  const [batch, setBatch] = useState('')
  const [coreSubjects, setCoreSubjects] = useState<string[]>([])
  const [electiveSubjects, setElectiveSubjects] = useState<string[]>([])
  const [overrideCore, setOverrideCore] = useState(false)
  const [changeReason, setChangeReason] = useState('')
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false)
  const [impactedNames, setImpactedNames] = useState<string[]>([])

  const initRef = useRef({
    student,
    academics,
  })
  initRef.current = { student, academics }
  const studentInitKey = `${student?.id ?? ''}:${student?.updatedAt ?? ''}:${academics?.academicYear ?? ''}:${academics?.class ?? ''}:${academics?.section ?? ''}`

  useEffect(() => {
    const curStudent = initRef.current.student
    const curAcademics = initRef.current.academics
    if (!curStudent) return
    setProgram(curAcademics?.program ?? curStudent.program ?? '')
    setAcademicYear(curAcademics?.academicYear ?? curStudent.academicYear ?? '')
    setSemester(curAcademics?.semester ?? curStudent.semester ?? '')
    setClassName(curAcademics?.class ?? curStudent.class ?? '')
    setSection(curAcademics?.section ?? curStudent.section ?? '')
    setBatch(curAcademics?.batch ?? curStudent.batch ?? '')
    setCoreSubjects(
      curAcademics?.coreSubjects?.length
        ? curAcademics.coreSubjects
        : curStudent.coreSubjects?.length
          ? curStudent.coreSubjects
          : (curStudent.subjects ?? []),
    )
    setElectiveSubjects(curAcademics?.electiveSubjects ?? curStudent.electiveSubjects ?? [])
    setOverrideCore(false)
    setChangeReason('')
  }, [studentInitKey])

  const { data: options, isFetching: optionsLoading } = useStudentEnrollmentOptions(studentId, {
    academicYear: academicYear || undefined,
    program: program || undefined,
    className: className || undefined,
    sectionName: section || undefined,
  })

  const { data: history = [] } = useStudentEnrollmentHistory(studentId)

  const { data: timetableSlots = [], isFetching: timetableLoading } = useTimetableGrid({
    ...scope,
    class: className || '—',
    section: section || '—',
  })

  const electiveRef = useRef<string[]>(electiveSubjects)
  electiveRef.current = electiveSubjects
  const optionCoreSubjects = options?.coreSubjects
  const optionElectiveSubjects = options?.electiveSubjects

  // Auto-select compulsory core subjects whenever curriculum options change and not overridden
  useEffect(() => {
    if (!optionCoreSubjects || overrideCore) return
    const configuredCoreNames = optionCoreSubjects.map((s) => s.name)
    const electiveNames = new Set((optionElectiveSubjects ?? []).map((e) => e.name))
    const selectedElectives = new Set(electiveRef.current)
    if (configuredCoreNames.length > 0) {
      setCoreSubjects((prev) => {
        const merged = [...new Set([...configuredCoreNames, ...prev.filter((p) => !electiveNames.has(p))])]
        return merged.filter((s) => !selectedElectives.has(s))
      })
    }
  }, [optionCoreSubjects, optionElectiveSubjects, className, academicYear, overrideCore])

  const editable = canUpdate && !readOnly && canSection('academic_enrollment', 'edit')
  const canOverrideCore = Boolean(
    user?.role && ['admin', 'super_admin', 'principal'].includes(user.role),
  )
  const canConfigureClassTeacher = Boolean(
    user?.role && ['admin', 'super_admin', 'principal', 'hod'].includes(user.role),
  )

  const yearOptions = useMemo(() => {
    const labels = (options?.academicYears ?? []).map((y) => y.label).filter(Boolean)
    if (academicYear && !labels.includes(academicYear)) labels.unshift(academicYear)
    return [...new Set(labels)]
  }, [options?.academicYears, academicYear])

  const programOptions = useMemo(() => {
    const list = [...(options?.programs ?? [])]
    if (program && !list.includes(program)) list.unshift(program)
    return [...new Set(list)]
  }, [options?.programs, program])

  const semesterOptions = useMemo(() => {
    const list = [...(options?.semesters ?? [])]
    if (semester && !list.includes(semester)) list.unshift(semester)
    return [...new Set(list)]
  }, [options?.semesters, semester])

  const classOptions = useMemo(() => {
    const list = (options?.classes ?? []).map((c) => c.name).filter(Boolean)
    if (className && !list.includes(className)) list.unshift(className)
    return [...new Set(list)]
  }, [options?.classes, className])

  const sectionOptions = useMemo(() => {
    const list = (options?.sections ?? []).map((s) => s.name).filter(Boolean)
    if (section && !list.includes(section)) list.unshift(section)
    return [...new Set(list)]
  }, [options?.sections, section])

  const coreOptionList: EnrollmentSubjectOption[] = useMemo(() => {
    const base = [...(options?.coreSubjects ?? [])]
    for (const existingSub of coreSubjects) {
      if (!base.some((b) => b.name.toLowerCase() === existingSub.toLowerCase())) {
        base.push({ name: existingSub })
      }
    }
    return base
  }, [options?.coreSubjects, coreSubjects])

  const electiveOptionList: EnrollmentSubjectOption[] = useMemo(() => {
    const base = [...(options?.electiveSubjects ?? [])]
    for (const existingSub of electiveSubjects) {
      if (!base.some((b) => b.name.toLowerCase() === existingSub.toLowerCase())) {
        base.push({ name: existingSub })
      }
    }
    return base
  }, [options?.electiveSubjects, electiveSubjects])

  const liveClassTeacher = options?.classTeacher ?? (
    academics?.classTeacherName
      ? {
          configured: Boolean(academics.classTeacherConfigured ?? academics.classTeacherName),
          teacherId: academics.classTeacherId,
          teacherName: academics.classTeacherName,
          employeeId: academics.classTeacherEmployeeId,
          avatarUrl: academics.classTeacherAvatarUrl,
        }
      : { configured: false }
  )

  const handleYearChange = (nextYear: string) => {
    setAcademicYear(nextYear)
    setChangeReason((prev) => prev || `Academic year changed to ${nextYear}`)
  }

  const handleClassChange = (nextClass: string) => {
    setClassName(nextClass)
    const matched = options?.classes.find((c) => c.name === nextClass)
    if (matched && matched.sections.length > 0 && !matched.sections.includes(section)) {
      setSection(matched.sections[0])
    }
  }

  const performSave = () => {
    if (!className.trim() || !section.trim()) {
      toast.error('Class and section are required')
      return
    }
    const minElective = options?.electiveRules?.min ?? 0
    const maxElective = options?.electiveRules?.max ?? 10
    if (electiveSubjects.length < minElective) {
      toast.error(`Select at least ${minElective} elective subject(s)`)
      return
    }
    if (electiveSubjects.length > maxElective) {
      toast.error(`Select at most ${maxElective} elective subject(s)`)
      return
    }
    const overlap = coreSubjects.filter((s) => electiveSubjects.includes(s))
    if (overlap.length > 0) {
      toast.error(`Subject cannot be both core and elective: ${overlap.join(', ')}`)
      return
    }

    const yearChanged = Boolean(academicYear && student?.academicYear && academicYear !== student.academicYear)
    const classChanged = Boolean(
      (className && student?.class && className !== student.class) ||
      (section && student?.section && section !== student.section),
    )
    const changeType = yearChanged
      ? 'promotion'
      : classChanged
        ? 'transfer'
        : 'update'

    enrollAcademics.mutate({
      id: studentId,
      data: {
        program: program.trim() || undefined,
        academicYear: academicYear.trim() || undefined,
        semester: semester.trim() || undefined,
        class: className.trim(),
        section: section.trim(),
        batch: batch.trim() || undefined,
        coreSubjects,
        electiveSubjects,
        overrideCore: canOverrideCore ? overrideCore : false,
        changeType,
        reason: changeReason.trim() || undefined,
      },
    })
  }

  const handleSaveClick = () => {
    const nextAll = new Set([...coreSubjects, ...electiveSubjects])
    const previouslyActive = (options?.activeEnrollments ?? []).map((e) => e.subjectName)
    const removed = previouslyActive.filter((name) => !nextAll.has(name))
    const impacted = removed.filter((name) => {
      const impact = options?.impactedSubjects?.[name]
      return impact && (impact.marksCount > 0 || impact.attendanceCount > 0)
    })

    if (impacted.length > 0) {
      setImpactedNames(impacted)
      setConfirmRemoveOpen(true)
      return
    }
    performSave()
  }

  if (!student) return null

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8E7F3] bg-[#EDF6FA]/60 px-4 py-3">
        <p className="text-sm text-[#4B6580]">
          Single Source of Truth enrollment: Class Teacher, subjects, attendance rosters, gradebooks, and exams synchronize automatically from School Setup and Curriculum.
        </p>
        {optionsLoading && (
          <Badge variant="secondary" className="text-xs">Syncing setup…</Badge>
        )}
      </div>

      {/* Auto-Linked Class Teacher Banner */}
      <div className="rounded-2xl border border-[#D8E7F3] bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {liveClassTeacher.configured && liveClassTeacher.teacherName ? (
              <UserAvatar
                avatarUrl={liveClassTeacher.avatarUrl}
                firstName={liveClassTeacher.teacherName.split(' ')[0]}
                lastName={liveClassTeacher.teacherName.split(' ').slice(1).join(' ')}
                size="md"
                className="h-12 w-12 ring-2 ring-[#00C9D2]/40"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 border border-amber-200 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#52677D]">
                  Class Teacher · {className || '—'}-{section || '—'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-[#008C95] border border-teal-200">
                  <ShieldCheck className="h-3 w-3" />
                  Auto-linked from Class Setup
                </span>
              </div>
              {liveClassTeacher.configured && liveClassTeacher.teacherName ? (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-bold text-[#082B4C]">{liveClassTeacher.teacherName}</p>
                  {liveClassTeacher.employeeId && (
                    <Badge variant="outline" className="text-xs font-mono">
                      ID: {liveClassTeacher.employeeId}
                    </Badge>
                  )}
                </div>
              ) : (
                <p className="text-sm font-medium text-amber-700">
                  Class Teacher Not Assigned for Class {className || '—'}-{section || '—'}
                </p>
              )}
            </div>
          </div>

          {!liveClassTeacher.configured && canConfigureClassTeacher && (
            <Button asChild size="sm" variant="outline">
              <Link to="/classes">
                Configure Class Teacher
                <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Dependent Academic Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium mb-1.5">Academic Year</label>
          <Select value={academicYear || undefined} onValueChange={handleYearChange} disabled={!editable}>
            <SelectTrigger><SelectValue placeholder="Select academic year" /></SelectTrigger>
            <SelectContent>
              {yearOptions.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1.5">Program / Course</label>
          <Select value={program || undefined} onValueChange={setProgram} disabled={!editable}>
            <SelectTrigger><SelectValue placeholder="Select program" /></SelectTrigger>
            <SelectContent>
              {programOptions.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1.5">Semester / Term</label>
          <Select value={semester || undefined} onValueChange={setSemester} disabled={!editable}>
            <SelectTrigger><SelectValue placeholder="Select semester / term" /></SelectTrigger>
            <SelectContent>
              {semesterOptions.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1.5">Allocated Class</label>
          <Select value={className || undefined} onValueChange={handleClassChange} disabled={!editable}>
            <SelectTrigger><SelectValue placeholder="Select class" /></SelectTrigger>
            <SelectContent>
              {classOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1.5">Section / Division</label>
          <Select value={section || undefined} onValueChange={setSection} disabled={!editable}>
            <SelectTrigger><SelectValue placeholder="Select section" /></SelectTrigger>
            <SelectContent>
              {sectionOptions.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <Input
          label="Batch"
          value={batch}
          onChange={(e) => setBatch(e.target.value)}
          disabled={!editable}
          placeholder="Optional batch"
        />
      </div>

      {/* Subject Registration & Gradebook Sync */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#008C95]" />
              <p className="text-sm font-semibold text-[#082B4C]">Core Subject Registration</p>
            </div>
            {editable && canOverrideCore && (
              <label className="inline-flex items-center gap-1.5 text-xs text-[#52677D] cursor-pointer">
                <Checkbox
                  checked={overrideCore}
                  onCheckedChange={(v) => setOverrideCore(Boolean(v))}
                />
                <span>Override compulsory lock</span>
              </label>
            )}
          </div>
          {coreOptionList.length === 0 ? (
            <p className="text-xs text-[var(--color-muted)]">
              No subjects configured for Class {className || '—'}-{section || '—'} in Class Subjects setup yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {coreOptionList.map((subj) => {
                const isConfiguredCore = options?.coreSubjects.some((c) => c.name === subj.name)
                const locked = Boolean(isConfiguredCore && !overrideCore)
                const disabled = !editable || locked || electiveSubjects.includes(subj.name)
                const checked = coreSubjects.includes(subj.name)
                return (
                  <label
                    key={subj.name}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm',
                      checked ? 'border-teal-200 bg-teal-50/50' : 'border-[var(--color-border)]',
                      disabled && 'opacity-75',
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Checkbox
                        checked={checked}
                        disabled={disabled}
                        onCheckedChange={() => {
                          if (!disabled) setCoreSubjects(toggleValue(coreSubjects, subj.name))
                        }}
                      />
                      <span className="truncate font-medium">{subj.name}</span>
                    </span>
                    <span className="shrink-0 flex items-center gap-1 text-[11px] text-[#52677D]">
                      {locked && <Lock className="h-3 w-3 text-teal-700" />}
                      {subj.teacherName ? subj.teacherName.split(' ')[0] : ''}
                    </span>
                  </label>
                )
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[#008C95]" />
              <p className="text-sm font-semibold text-[#082B4C]">Elective Selection</p>
            </div>
            {options?.electiveRules && (
              <Badge variant="secondary" className="text-[11px]">
                Min {options.electiveRules.min} · Max {options.electiveRules.max} ({electiveSubjects.length} selected)
              </Badge>
            )}
          </div>
          {electiveOptionList.length === 0 ? (
            <p className="text-xs text-[var(--color-muted)]">No elective subjects configured for this class.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {electiveOptionList.map((subj) => {
                const isInCore = coreSubjects.includes(subj.name)
                const atMax = Boolean(
                  options?.electiveRules &&
                  !electiveSubjects.includes(subj.name) &&
                  electiveSubjects.length >= options.electiveRules.max,
                )
                const disabled = !editable || isInCore || atMax
                const checked = electiveSubjects.includes(subj.name)
                return (
                  <label
                    key={subj.name}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm',
                      checked ? 'border-cyan-200 bg-cyan-50/50' : 'border-[var(--color-border)]',
                      disabled && 'opacity-70',
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Checkbox
                        checked={checked}
                        disabled={disabled}
                        onCheckedChange={() => {
                          if (!disabled) setElectiveSubjects(toggleValue(electiveSubjects, subj.name))
                        }}
                      />
                      <span className="truncate font-medium">{subj.name}</span>
                    </span>
                    {subj.teacherName && (
                      <span className="shrink-0 text-[11px] text-[#52677D]">{subj.teacherName.split(' ')[0]}</span>
                    )}
                  </label>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Synchronized Gradebook & Reason */}
      {editable && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="sm:col-span-2">
            <Input
              label="Transfer / Change Reason (optional audit note)"
              value={changeReason}
              onChange={(e) => setChangeReason(e.target.value)}
              placeholder="e.g. Section transfer, annual promotion, elective swap"
            />
          </div>
          <div className="flex justify-end">
            <Button
              onClick={handleSaveClick}
              disabled={!className.trim() || !section.trim() || enrollAcademics.isPending}
              isLoading={enrollAcademics.isPending}
              className="w-full sm:w-auto"
            >
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              Save &amp; Synchronize Enrollment
            </Button>
          </div>
        </div>
      )}

      {/* Synchronized Timetable Mapping */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-[var(--color-muted)]" />
          <h3 className="text-sm font-semibold">Timetable mapping · Class {className}-{section}</h3>
        </div>
        {timetableLoading && <p className="text-sm text-[var(--color-muted)]">Loading timetable…</p>}
        {!timetableLoading && timetableSlots.length === 0 && (
          <p className="text-sm text-[var(--color-muted)]">No timetable for this class/section. Configure under Timetable.</p>
        )}
        {timetableSlots.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-white">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[var(--color-muted)] bg-[var(--color-muted)]/10">
                  <th className="px-3 py-2">Day</th>
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2">Time</th>
                  <th className="px-3 py-2">Subject</th>
                  <th className="px-3 py-2">Teacher</th>
                  <th className="px-3 py-2">Room</th>
                </tr>
              </thead>
              <tbody>
                {timetableSlots.map((slot) => (
                  <tr key={slot.id} className="border-t border-[var(--color-border)]">
                    <td className="px-3 py-2 capitalize">{slot.dayOfWeek}</td>
                    <td className="px-3 py-2">{slot.period}</td>
                    <td className="px-3 py-2">{slot.startTime} – {slot.endTime}</td>
                    <td className="px-3 py-2">{slot.subject}</td>
                    <td className="px-3 py-2">{slot.teacherName || '—'}</td>
                    <td className="px-3 py-2">{slot.room || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Historical Enrollment Audit */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[var(--color-muted)]" />
          <h3 className="text-sm font-semibold">Enrollment &amp; Class Teacher History</h3>
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)]">No historical enrollment changes recorded yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-white">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[var(--color-muted)] bg-[var(--color-muted)]/10">
                  <th className="px-3 py-2">Academic Year</th>
                  <th className="px-3 py-2">Class / Section</th>
                  <th className="px-3 py-2">Class Teacher</th>
                  <th className="px-3 py-2">Subjects</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Effective</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-t border-[var(--color-border)]">
                    <td className="px-3 py-2 font-medium">{h.academicYear}</td>
                    <td className="px-3 py-2">{h.className}-{h.sectionName}</td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3 w-3 text-[#008C95]" />
                        {h.classTeacherName || 'Unassigned'}
                      </span>
                    </td>
                    <td className="px-3 py-2 max-w-[260px] truncate">{h.subjects.join(', ') || '—'}</td>
                    <td className="px-3 py-2 capitalize">{h.changeType}</td>
                    <td className="px-3 py-2 text-[var(--color-muted)]">
                      {formatDate(h.effectiveFrom)}
                      {h.effectiveTo ? ` → ${formatDate(h.effectiveTo)}` : ' (Current)'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmRemoveOpen}
        onOpenChange={setConfirmRemoveOpen}
        title="Preserve historical marks and attendance?"
        description={`Removing (${impactedNames.join(', ')}) has recorded marks or attendance. Active enrollment and gradebook membership for future assessments will end, while all historical marks and attendance remain preserved.`}
        confirmLabel="Confirm & Synchronize"
        onConfirm={() => {
          setConfirmRemoveOpen(false)
          performSave()
        }}
      />
    </div>
  )
}
