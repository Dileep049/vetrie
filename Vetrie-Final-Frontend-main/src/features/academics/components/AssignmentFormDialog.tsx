import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Assignment } from '../types/assignment'
import { useSchoolClasses } from '@/features/school/hooks/useSchool'
import {
  ConnectedSubjectSelect,
  ConnectedTeacherSelect,
} from '@/features/school/components/ConnectedAcademicSelectors'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  title: z.string().min(2),
  description: z.string().min(5),
  instructions: z.string().optional(),
  attachmentUrl: z.string().optional(),
  subject: z.string().min(2),
  assignmentType: z.enum(['project', 'lab', 'essay', 'presentation', 'group_work']),
  class: z.string().min(1),
  section: z.string().min(1),
  classId: z.string().optional(),
  sectionId: z.string().optional(),
  teacherId: z.string().min(1),
  teacherName: z.string().min(2),
  assignedDate: z.string().min(1),
  dueDate: z.string().min(1),
  maxMarks: z.number().min(1),
  status: z.enum(['open', 'closed', 'graded']),
})

type FormData = z.infer<typeof schema>

interface AssignmentFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  assignment?: Assignment | null
  teachers: { id: string; name: string }[]
  classOptions?: string[]
  sectionOptions?: string[]
  subjects?: string[]
  onClassChange?: (className: string) => void
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function AssignmentFormDialog({
  open, onOpenChange, assignment, teachers, classOptions = [], sectionOptions = [],
  subjects = [], onClassChange, onSubmit, isLoading,
}: AssignmentFormDialogProps) {
  const { data: classesData } = useSchoolClasses({ limit: 100, status: 'active' })
  const classes = useMemo(() => classesData?.data ?? [], [classesData?.data])

  const { register, handleSubmit, reset, setValue, watch } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '', description: '', instructions: '', attachmentUrl: '',
      subject: '', assignmentType: 'project',
      class: classOptions[0] ?? '10', section: sectionOptions[0] ?? 'A',
      teacherId: '', teacherName: '',
      assignedDate: '', dueDate: '', maxMarks: 20, status: 'open',
    },
  })

  const teacherId = watch('teacherId')
  const assignmentType = watch('assignmentType')
  const status = watch('status')
  const classValue = watch('class')
  const sectionValue = watch('section')
  const subjectValue = watch('subject')

  const matchedClass = useMemo(
    () => classes.find((c) => c.gradeLabel === classValue || c.id === classValue),
    [classes, classValue],
  )
  const resolvedClassOptions = useMemo(
    () => (classOptions.length > 0 ? classOptions : classes.map((c) => c.gradeLabel)),
    [classOptions, classes],
  )
  const resolvedSectionOptions = useMemo(
    () =>
      sectionOptions.length > 0
        ? sectionOptions
        : (matchedClass?.sections ?? []).map((s) => s.name),
    [sectionOptions, matchedClass],
  )

  useEffect(() => {
    if (assignment) {
      reset({
        title: assignment.title,
        description: assignment.description,
        instructions: assignment.instructions ?? '',
        attachmentUrl: assignment.attachmentUrl ?? '',
        subject: assignment.subject,
        assignmentType: assignment.assignmentType,
        class: assignment.class,
        section: assignment.section,
        classId: assignment.classId,
        sectionId: assignment.sectionId,
        teacherId: assignment.teacherId,
        teacherName: assignment.teacherName,
        assignedDate: assignment.assignedDate?.slice(0, 10),
        dueDate: assignment.dueDate?.slice(0, 10),
        maxMarks: assignment.maxMarks,
        status: assignment.status,
      })
    } else {
      const today = new Date().toISOString().split('T')[0]
      reset({
        title: '', description: '', instructions: '', attachmentUrl: '',
        subject: subjects[0] ?? '', assignmentType: 'project',
        class: classOptions[0] ?? '10', section: sectionOptions[0] ?? 'A',
        teacherId: teachers[0]?.id ?? '', teacherName: teachers[0]?.name ?? '',
        assignedDate: today, dueDate: '', maxMarks: 20, status: 'open',
      })
    }
  }, [assignment, open, reset, teachers, classOptions, sectionOptions, subjects])

  useEffect(() => {
    const teacher = teachers.find((t) => t.id === teacherId)
    if (teacher) setValue('teacherName', teacher.name)
  }, [teacherId, teachers, setValue])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{assignment ? 'Edit Assignment' : 'New Assignment'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Title" {...register('title')} required />
          <Textarea label="Description" {...register('description')} rows={3} required />
          <Textarea label="Instructions (optional)" {...register('instructions')} rows={2} />
          <Input label="Attachment URL (optional)" {...register('attachmentUrl')} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {classes.length > 0 ? (
              <ConnectedSubjectSelect
                academicYear={matchedClass?.academicYear}
                classId={matchedClass?.id}
                className={classValue}
                sectionName={sectionValue}
                value={subjectValue}
                onChange={(name) => {
                  setValue('subject', name)
                  setValue('teacherId', '')
                  setValue('teacherName', '')
                }}
              />
            ) : subjects.length > 0 ? (
              <div>
                <label className="block text-sm font-medium mb-1.5">Subject</label>
                <Select value={subjectValue || undefined} onValueChange={(v) => setValue('subject', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {subjects.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <Input label="Subject" {...register('subject')} required />
            )}
            <Select value={assignmentType} onValueChange={(v) => setValue('assignmentType', v as FormData['assignmentType'])}>
              <SelectTrigger label="Type"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="project">Project</SelectItem>
                <SelectItem value="lab">Lab</SelectItem>
                <SelectItem value="essay">Essay</SelectItem>
                <SelectItem value="presentation">Presentation</SelectItem>
                <SelectItem value="group_work">Group Work</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {resolvedClassOptions.length > 0 ? (
              <div>
                <label className="block text-sm font-medium mb-1.5">Class</label>
                <Select
                  value={classValue}
                  onValueChange={(v) => {
                    const cls = classes.find((c) => c.gradeLabel === v)
                    setValue('class', v)
                    if (cls?.sections?.[0]?.name) setValue('section', cls.sections[0].name)
                    setValue('subject', '')
                    setValue('teacherId', '')
                    setValue('teacherName', '')
                    onClassChange?.(v)
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {resolvedClassOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <Input label="Class" {...register('class')} required />
            )}
            {resolvedSectionOptions.length > 0 ? (
              <div>
                <label className="block text-sm font-medium mb-1.5">Section</label>
                <Select
                  value={sectionValue}
                  onValueChange={(v) => {
                    setValue('section', v)
                    setValue('subject', '')
                    setValue('teacherId', '')
                    setValue('teacherName', '')
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {resolvedSectionOptions.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <Input label="Section" {...register('section')} required />
            )}
            <Input label="Max Marks" type="number" {...register('maxMarks', { valueAsNumber: true })} required />
          </div>
          {classes.length > 0 ? (
            <ConnectedTeacherSelect
              roleFilter="subject_teacher"
              academicYear={matchedClass?.academicYear}
              classId={matchedClass?.id}
              className={classValue}
              sectionName={sectionValue}
              subject={subjectValue}
              value={teacherId}
              onChange={(id, name) => {
                setValue('teacherId', id)
                setValue('teacherName', name)
              }}
            />
          ) : (
            <Select value={teacherId || undefined} onValueChange={(v) => setValue('teacherId', v)}>
              <SelectTrigger label="Teacher"><SelectValue /></SelectTrigger>
              <SelectContent>
                {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Assigned Date" type="date" {...register('assignedDate')} required />
            <Input label="Due Date" type="date" {...register('dueDate')} required />
          </div>
          <Select value={status} onValueChange={(v) => setValue('status', v as FormData['status'])}>
            <SelectTrigger label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
              <SelectItem value="graded">Graded</SelectItem>
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isLoading}>{assignment ? 'Update' : 'Create'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
