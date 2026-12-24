import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Trash2, Users } from 'lucide-react'
import type { CourseAssessment, CourseMaterial, LMSCourse } from '../types/lms'
import {
  useAcademicMappingStudents,
  useSchoolClasses,
} from '@/features/school/hooks/useSchool'
import { useCourseStudents } from '../hooks/useAcademics'
import {
  ConnectedSubjectSelect,
  ConnectedTeacherSelect,
} from '@/features/school/components/ConnectedAcademicSelectors'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@/components/ui'

const schema = z.object({
  title: z.string().min(2),
  description: z.string().min(10),
  academicYear: z.string().optional(),
  subjectId: z.string().optional(),
  subject: z.string().min(2),
  classId: z.string().optional(),
  class: z.string().min(1),
  sectionId: z.string().optional(),
  section: z.string().min(1),
  teacherId: z.string().min(1),
  teacherName: z.string().min(2),
  status: z.enum(['draft', 'published', 'archived']),
  chaptersCount: z.number().min(0),
  durationMinutes: z.number().min(0),
})

type FormData = z.infer<typeof schema>

interface CourseFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  course?: LMSCourse | null
  teachers: { id: string; name: string }[]
  onSubmit: (data: FormData & { materials: CourseMaterial[]; assessments: CourseAssessment[] }) => void
  isLoading?: boolean
}

export function CourseFormDialog({
  open,
  onOpenChange,
  course,
  teachers,
  onSubmit,
  isLoading,
}: CourseFormDialogProps) {
  const { data: classesData } = useSchoolClasses({ limit: 100, status: 'active' })
  const classes = useMemo(() => classesData?.data ?? [], [classesData?.data])

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      description: '',
      academicYear: '',
      subjectId: '',
      subject: '',
      classId: '',
      class: '',
      sectionId: '',
      section: '',
      teacherId: '',
      teacherName: '',
      status: 'draft',
      chaptersCount: 5,
      durationMinutes: 60,
    },
  })

  const [selectedClassId, setSelectedClassId] = useState('')
  const [materials, setMaterials] = useState<CourseMaterial[]>([])
  const [assessments, setAssessments] = useState<CourseAssessment[]>([])
  const [matTitle, setMatTitle] = useState('')
  const [matType, setMatType] = useState<CourseMaterial['type']>('note')
  const [matUrl, setMatUrl] = useState('')
  const [assessTitle, setAssessTitle] = useState('')
  const [assessType, setAssessType] = useState<CourseAssessment['type']>('assignment')
  const [assessMaxMarks, setAssessMaxMarks] = useState('20')

  const academicYear = watch('academicYear')
  const className = watch('class')
  const sectionId = watch('sectionId')
  const sectionName = watch('section')
  const subjectId = watch('subjectId')
  const subject = watch('subject')
  const teacherId = watch('teacherId')
  const status = watch('status')

  const selectedClass = useMemo(
    () =>
      classes.find(
        (c) =>
          (selectedClassId && c.id === selectedClassId) ||
          (className && c.gradeLabel === className),
      ) ?? null,
    [classes, selectedClassId, className],
  )

  const configuredSections = selectedClass?.sections ?? []

  const { data: mappedStudentsData, isFetching: loadingMappedStudents } =
    useAcademicMappingStudents({
      academicYear: academicYear || selectedClass?.academicYear,
      classId: selectedClass?.id,
      className: selectedClass?.gradeLabel || className,
      sectionId: sectionId || undefined,
      sectionName: sectionName || undefined,
      subject: subject || undefined,
      enabled: open && Boolean(selectedClass?.gradeLabel || className),
    })

  const { data: savedCourseStudents } = useCourseStudents(open && course?.id ? course.id : undefined)

  const previewStudents = useMemo(() => {
    if (mappedStudentsData?.length) return mappedStudentsData
    if (savedCourseStudents?.length) return savedCourseStudents
    return []
  }, [mappedStudentsData, savedCourseStudents])

  useEffect(() => {
    if (course) {
      const matched = classes.find(
        (c) => c.id === course.classId || c.gradeLabel === course.class,
      )
      setSelectedClassId(matched?.id ?? course.classId ?? '')
      setMaterials(course.materials ?? [])
      setAssessments(course.assessments ?? [])
      reset({
        title: course.title,
        description: course.description,
        academicYear: course.academicYear ?? matched?.academicYear ?? '',
        subjectId: course.subjectId ?? '',
        subject: course.subject,
        classId: course.classId ?? matched?.id ?? '',
        class: course.class,
        sectionId: course.sectionId ?? '',
        section: course.section,
        teacherId: course.teacherId,
        teacherName: course.teacherName,
        status: course.status,
        chaptersCount: course.chaptersCount,
        durationMinutes: course.durationMinutes,
      })
    } else {
      const firstClass = classes[0]
      const firstSection = firstClass?.sections?.[0]
      setSelectedClassId(firstClass?.id ?? '')
      setMaterials([])
      setAssessments([])
      reset({
        title: '',
        description: '',
        academicYear: firstClass?.academicYear ?? '',
        subjectId: '',
        subject: '',
        classId: firstClass?.id ?? '',
        class: firstClass?.gradeLabel ?? '',
        sectionId: firstSection?.id ?? '',
        section: firstSection?.name ?? '',
        teacherId: '',
        teacherName: '',
        status: 'draft',
        chaptersCount: 5,
        durationMinutes: 60,
      })
    }
  }, [course, open, reset, classes])

  useEffect(() => {
    const t = teachers.find((x) => x.id === teacherId)
    if (t && !watch('teacherName')) setValue('teacherName', t.name)
  }, [teacherId, teachers, setValue, watch])

  const handleClassSelect = (cId: string) => {
    const cls = classes.find((c) => c.id === cId)
    setSelectedClassId(cId)
    const firstSec = cls?.sections?.[0]
    setValue('classId', cls?.id ?? '')
    setValue('class', cls?.gradeLabel ?? '')
    setValue('academicYear', cls?.academicYear ?? '')
    setValue('sectionId', firstSec?.id ?? '')
    setValue('section', firstSec?.name ?? '')
    setValue('subject', '')
    setValue('subjectId', '')
    setValue('teacherId', '')
    setValue('teacherName', '')
  }

  const handleSectionSelect = (sVal: string) => {
    const sec = configuredSections.find((s) => s.id === sVal || s.name === sVal)
    setValue('sectionId', sec?.id ?? '')
    setValue('section', sec?.name ?? sVal)
    setValue('subject', '')
    setValue('subjectId', '')
    setValue('teacherId', '')
    setValue('teacherName', '')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{course ? 'Edit LMS Course' : 'New LMS Course'}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={handleSubmit((formData) =>
            onSubmit({
              ...formData,
              chaptersCount: materials.length > 0 ? Math.max(formData.chaptersCount, materials.length) : formData.chaptersCount,
              materials,
              assessments,
            }),
          )}
          className="space-y-4"
        >
          <Input label="Course Title" error={errors.title?.message} {...register('title')} required />
          <Textarea
            label="Description"
            error={errors.description?.message}
            {...register('description')}
            rows={3}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {classes.length > 0 ? (
              <Select value={selectedClass?.id || undefined} onValueChange={handleClassSelect}>
                <SelectTrigger label="Grade / Class">
                  <SelectValue placeholder="Select grade/class" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.gradeLabel} ({c.academicYear})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input label="Class" error={errors.class?.message} {...register('class')} required />
            )}

            {configuredSections.length > 0 ? (
              <Select
                value={sectionId || configuredSections.find((s) => s.name === sectionName)?.id || undefined}
                onValueChange={handleSectionSelect}
              >
                <SelectTrigger label="Section">
                  <SelectValue placeholder="Select section" />
                </SelectTrigger>
                <SelectContent>
                  {configuredSections.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      Section {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input label="Section" error={errors.section?.message} {...register('section')} required />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ConnectedSubjectSelect
              academicYear={academicYear || selectedClass?.academicYear}
              classId={selectedClass?.id}
              className={selectedClass?.gradeLabel || className}
              sectionId={sectionId}
              sectionName={sectionName}
              value={subject}
              onChange={(name, id) => {
                setValue('subject', name)
                setValue('subjectId', id ?? '')
                setValue('teacherId', '')
                setValue('teacherName', '')
              }}
            />

            <ConnectedTeacherSelect
              roleFilter="lms_instructor"
              academicYear={academicYear || selectedClass?.academicYear}
              classId={selectedClass?.id}
              className={selectedClass?.gradeLabel || className}
              sectionId={sectionId}
              sectionName={sectionName}
              subject={subject}
              subjectId={subjectId}
              value={teacherId}
              onChange={(id, name) => {
                setValue('teacherId', id)
                setValue('teacherName', name)
              }}
              label="LMS Instructor"
              placeholder="Select eligible LMS instructor"
            />
          </div>

          {(errors.subject?.message || errors.teacherId?.message) && (
            <p className="text-xs text-[var(--color-danger)]">
              {errors.subject?.message || errors.teacherId?.message}
            </p>
          )}

          {/* Auto-loaded Enrolled Students Preview */}
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-foreground)]">
                <Users className="h-3.5 w-3.5 text-[#008C95]" />
                Auto-Linked Enrolled Students
              </span>
              <Badge variant="outline" className="text-[11px]">
                {loadingMappedStudents ? 'Loading...' : `${previewStudents.length} students`}
              </Badge>
            </div>
            {previewStudents.length === 0 ? (
              <p className="text-[11px] text-[var(--color-muted)]">
                Enrolled active students in {className || 'selected grade'}-{sectionName || 'section'} will automatically sync to this course upon save.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {previewStudents.slice(0, 18).map((s) => (
                  <Badge key={s.id} variant="secondary" className="text-[11px] font-normal">
                    {s.name} ({s.admissionNumber || s.studentCode})
                  </Badge>
                ))}
                {previewStudents.length > 18 && (
                  <Badge variant="outline" className="text-[11px]">
                    +{previewStudents.length - 18} more
                  </Badge>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Chapters"
              type="number"
              {...register('chaptersCount', { valueAsNumber: true })}
              required
            />
            <Input
              label="Duration (min)"
              type="number"
              {...register('durationMinutes', { valueAsNumber: true })}
              required
            />
            <Select value={status} onValueChange={(v) => setValue('status', v as FormData['status'])}>
              <SelectTrigger label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="published">Published</SelectItem>
                <SelectItem value="archived">Archived</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Study Materials */}
          <div className="rounded-xl border border-[var(--color-border)] p-3 space-y-2.5">
            <p className="text-xs font-semibold text-[var(--color-foreground)]">
              Study Materials ({materials.length})
            </p>
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Material title (e.g. Chapter 1 Notes)"
                value={matTitle}
                onChange={(e) => setMatTitle(e.target.value)}
                className="flex-1 min-w-[160px]"
              />
              <Select value={matType} onValueChange={(v) => setMatType(v as CourseMaterial['type'])}>
                <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="note">Note</SelectItem>
                  <SelectItem value="video">Video</SelectItem>
                  <SelectItem value="document">Document</SelectItem>
                  <SelectItem value="link">Link</SelectItem>
                </SelectContent>
              </Select>
              <Input
                placeholder="Resource URL (optional)"
                value={matUrl}
                onChange={(e) => setMatUrl(e.target.value)}
                className="w-40"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  if (!matTitle.trim()) return
                  setMaterials((prev) => [
                    ...prev,
                    {
                      id: `mat-${Date.now()}-${prev.length + 1}`,
                      title: matTitle.trim(),
                      type: matType,
                      url: matUrl.trim() || undefined,
                    },
                  ])
                  setMatTitle('')
                  setMatUrl('')
                }}
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add
              </Button>
            </div>
            {materials.length > 0 && (
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {materials.map((m) => (
                  <div key={m.id} className="flex items-center justify-between text-xs rounded border border-[var(--color-border)] px-2.5 py-1.5">
                    <span className="truncate">{m.title} ({m.type})</span>
                    <button
                      type="button"
                      onClick={() => setMaterials((prev) => prev.filter((x) => x.id !== m.id))}
                      className="text-[var(--color-danger)] ml-2"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assessments & Gradebook Sync */}
          <div className="rounded-xl border border-[var(--color-border)] p-3 space-y-2.5">
            <p className="text-xs font-semibold text-[var(--color-foreground)]">
              Course Assessments ({assessments.length})
            </p>
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Assessment title"
                value={assessTitle}
                onChange={(e) => setAssessTitle(e.target.value)}
                className="flex-1 min-w-[160px]"
              />
              <Select value={assessType} onValueChange={(v) => setAssessType(v as CourseAssessment['type'])}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="assignment">Assignment</SelectItem>
                  <SelectItem value="quiz">Quiz</SelectItem>
                  <SelectItem value="exam">Exam</SelectItem>
                </SelectContent>
              </Select>
              <Input
                type="number"
                placeholder="Max Marks"
                value={assessMaxMarks}
                onChange={(e) => setAssessMaxMarks(e.target.value)}
                className="w-24"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  if (!assessTitle.trim()) return
                  setAssessments((prev) => [
                    ...prev,
                    {
                      id: `asmt-${Date.now()}-${prev.length + 1}`,
                      title: assessTitle.trim(),
                      type: assessType,
                      maxMarks: Number(assessMaxMarks) || 20,
                    },
                  ])
                  setAssessTitle('')
                }}
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add
              </Button>
            </div>
            {assessments.length > 0 && (
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {assessments.map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-xs rounded border border-[var(--color-border)] px-2.5 py-1.5">
                    <span className="truncate">{a.title} · {a.type} ({a.maxMarks ?? 20} marks)</span>
                    <button
                      type="button"
                      onClick={() => setAssessments((prev) => prev.filter((x) => x.id !== a.id))}
                      className="text-[var(--color-danger)] ml-2"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {course ? 'Update Course' : 'Create Course'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
