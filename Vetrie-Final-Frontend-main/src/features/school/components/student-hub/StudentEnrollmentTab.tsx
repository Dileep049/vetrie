import { useEffect, useMemo, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { useTenantScope } from '../../hooks/useTenantScope'
import { useStaff, useStudentMutations, useClassCatalog } from '../../hooks/useSchool'
import { useTimetableGrid } from '@/features/academics/hooks/useAcademics'
import { useStudentHub } from './StudentHubContext'
import {
  Button, Checkbox, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'
import { cn } from '@/utils/cn'

const PROGRAM_OPTIONS = [
  'Primary', 'Middle School', 'Secondary',
  'Higher Secondary — Science', 'Higher Secondary — Commerce', 'Higher Secondary — Arts',
]

const SEMESTER_OPTIONS = [
  'Year 1', 'Year 2', 'Semester 1', 'Semester 2', 'Term 1', 'Term 2', 'Term 3',
]

const CORE_SUBJECT_OPTIONS = [
  'Mathematics', 'English', 'Science', 'Physics', 'Chemistry', 'Biology',
  'History', 'Geography', 'Computer Science',
]

const ELECTIVE_SUBJECT_OPTIONS = [
  'Computer Science', 'Economics', 'Accountancy', 'Business Studies', 'Psychology',
  'Fine Arts', 'Physical Education', 'Music', 'Second Language',
]

function toggleValue(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

function SubjectChecklist({
  title, options, selected, disabledValues, onChange, readOnly,
}: {
  title: string
  options: string[]
  selected: string[]
  disabledValues?: string[]
  onChange: (next: string[]) => void
  readOnly?: boolean
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{title}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((subject) => {
          const disabled = Boolean(disabledValues?.includes(subject)) || readOnly
          return (
            <label
              key={subject}
              className={cn(
                'flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm',
                disabled && 'opacity-60',
              )}
            >
              <Checkbox
                checked={selected.includes(subject)}
                disabled={disabled}
                onCheckedChange={() => !readOnly && onChange(toggleValue(selected, subject))}
              />
              <span>{subject}</span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

export function StudentEnrollmentTab() {
  const scope = useTenantScope()
  const { studentId, data, canUpdate, readOnly } = useStudentHub()
  const { data: staffData } = useStaff({ ...scope, limit: 100, status: 'active' })
  const { data: catalog = [] } = useClassCatalog(scope)
  const { enrollAcademics } = useStudentMutations()
  const student = data?.student

  const teachers = useMemo(
    () => (staffData?.data ?? []).map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}` })),
    [staffData],
  )
  const classOptions = useMemo(() => [...new Set(catalog.map((c) => c.class))], [catalog])

  const [program, setProgram] = useState('')
  const [academicYear, setAcademicYear] = useState('')
  const [semester, setSemester] = useState('')
  const [className, setClassName] = useState('')
  const [section, setSection] = useState('')
  const [batch, setBatch] = useState('')
  const [coreSubjects, setCoreSubjects] = useState<string[]>([])
  const [electiveSubjects, setElectiveSubjects] = useState<string[]>([])
  const [classTeacherId, setClassTeacherId] = useState('')

  useEffect(() => {
    if (!student) return
    setProgram(student.program ?? '')
    setAcademicYear(student.academicYear ?? '')
    setSemester(student.semester ?? '')
    setClassName(student.class ?? '')
    setSection(student.section ?? '')
    setBatch(student.batch ?? '')
    setCoreSubjects(student.coreSubjects?.length ? student.coreSubjects : (student.subjects ?? []))
    setElectiveSubjects(student.electiveSubjects ?? [])
    setClassTeacherId(student.classTeacherId ?? '')
  }, [student?.id, student?.updatedAt])

  const { data: timetableSlots = [], isFetching: timetableLoading } = useTimetableGrid({
    ...scope,
    class: className || '—',
    section: section || '—',
  })

  const sectionOptions = useMemo(() => {
    const fromCatalog = catalog.filter((o) => o.class === className).map((o) => o.section)
    return [...new Set([...fromCatalog, 'A', 'B', 'C', 'D', section].filter(Boolean))]
  }, [catalog, className, section])

  const classTeacherName = teachers.find((t) => t.id === classTeacherId)?.name ?? ''
  const editable = canUpdate && !readOnly

  const handleSave = () => {
    if (!className.trim() || !section.trim()) return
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
        classTeacherId: classTeacherId || undefined,
        classTeacherName: classTeacherName || undefined,
      },
    })
  }

  if (!student) return null

  return (
    <div className="space-y-6 max-w-4xl">
      <p className="text-sm text-[var(--color-muted)]">
        Complete subject registration and electives here after admission. Attendance and timetable use the allocated class and section below.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium mb-1.5">Program / course</label>
          <Select value={program} onValueChange={setProgram} disabled={!editable}>
            <SelectTrigger><SelectValue placeholder="Select program" /></SelectTrigger>
            <SelectContent>
              {PROGRAM_OPTIONS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Input label="Academic year" value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} disabled={!editable} />
        <div>
          <label className="block text-sm font-medium mb-1.5">Semester / year</label>
          <Select value={semester} onValueChange={setSemester} disabled={!editable}>
            <SelectTrigger><SelectValue placeholder="Select semester" /></SelectTrigger>
            <SelectContent>
              {SEMESTER_OPTIONS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1.5">Allocated class</label>
          {classOptions.length > 0 ? (
            <Select value={className || undefined} onValueChange={setClassName} disabled={!editable}>
              <SelectTrigger><SelectValue placeholder="Select class" /></SelectTrigger>
              <SelectContent>
                {classOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : (
            <Input value={className} onChange={(e) => setClassName(e.target.value)} disabled={!editable} required />
          )}
        </div>
        <div>
          <label className="block text-sm font-medium mb-1.5">Section</label>
          <Select value={section} onValueChange={setSection} disabled={!editable}>
            <SelectTrigger><SelectValue placeholder="Section" /></SelectTrigger>
            <SelectContent>
              {sectionOptions.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Input label="Batch" value={batch} onChange={(e) => setBatch(e.target.value)} disabled={!editable} />
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="block text-sm font-medium mb-1.5">Class teacher</label>
          <Select value={classTeacherId} onValueChange={setClassTeacherId} disabled={!editable}>
            <SelectTrigger className="max-w-xl"><SelectValue placeholder="Select class teacher" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">None</SelectItem>
              {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SubjectChecklist title="Core subject registration" options={CORE_SUBJECT_OPTIONS} selected={coreSubjects} disabledValues={electiveSubjects} onChange={setCoreSubjects} readOnly={!editable} />
        <SubjectChecklist title="Elective selection" options={ELECTIVE_SUBJECT_OPTIONS} selected={electiveSubjects} disabledValues={coreSubjects} onChange={setElectiveSubjects} readOnly={!editable} />
      </div>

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
          <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[var(--color-muted)] bg-[var(--color-muted)]/10">
                  <th className="px-3 py-2">Day</th><th className="px-3 py-2">Period</th><th className="px-3 py-2">Time</th>
                  <th className="px-3 py-2">Subject</th><th className="px-3 py-2">Teacher</th><th className="px-3 py-2">Room</th>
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

      {editable && (
        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={!className.trim() || !section.trim() || enrollAcademics.isPending} isLoading={enrollAcademics.isPending}>
            Save academic enrollment
          </Button>
        </div>
      )}
    </div>
  )
}
