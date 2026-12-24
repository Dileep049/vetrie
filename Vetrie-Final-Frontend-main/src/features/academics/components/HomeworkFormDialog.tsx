import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Homework } from '../types/homework'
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
  description: z.string().min(10),
  subject: z.string().min(2),
  class: z.string().min(1),
  section: z.string().min(1),
  teacherId: z.string().min(1),
  teacherName: z.string().min(2),
  assignedDate: z.string().min(1),
  dueDate: z.string().min(1),
  status: z.enum(['assigned', 'submitted', 'graded', 'overdue']),
  submissionCount: z.number().min(0),
  totalStudents: z.number().min(1),
})

type FormData = z.infer<typeof schema>

interface HomeworkFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  homework?: Homework | null
  teachers: { id: string; name: string }[]
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function HomeworkFormDialog({
  open, onOpenChange, homework, teachers, onSubmit, isLoading,
}: HomeworkFormDialogProps) {
  const { data: classesData } = useSchoolClasses({ limit: 100, status: 'active' })
  const classes = useMemo(() => classesData?.data ?? [], [classesData?.data])

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '', description: '', subject: '', class: '10', section: 'A',
      teacherId: '', teacherName: '', assignedDate: '', dueDate: '',
      status: 'assigned', submissionCount: 0, totalStudents: 35,
    },
  })

  const classVal = watch('class')
  const sectionVal = watch('section')
  const subjectVal = watch('subject')
  const teacherId = watch('teacherId')
  const status = watch('status')

  const matchedClass = useMemo(
    () => classes.find((c) => c.gradeLabel === classVal || c.id === classVal),
    [classes, classVal],
  )
  const configuredSections = matchedClass?.sections ?? []

  useEffect(() => {
    if (homework) {
      reset({
        title: homework.title, description: homework.description, subject: homework.subject,
        class: homework.class, section: homework.section,
        teacherId: homework.teacherId, teacherName: homework.teacherName,
        assignedDate: homework.assignedDate, dueDate: homework.dueDate,
        status: homework.status, submissionCount: homework.submissionCount,
        totalStudents: homework.totalStudents,
      })
    } else {
      const today = new Date().toISOString().split('T')[0]
      reset({
        title: '', description: '', subject: '', class: '10', section: 'A',
        teacherId: teachers[0]?.id ?? '', teacherName: teachers[0]?.name ?? '',
        assignedDate: today, dueDate: '', status: 'assigned',
        submissionCount: 0, totalStudents: 35,
      })
    }
  }, [homework, open, reset, teachers])

  useEffect(() => {
    const teacher = teachers.find((t) => t.id === teacherId)
    if (teacher) setValue('teacherName', teacher.name)
  }, [teacherId, teachers, setValue])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{homework ? 'Edit Homework' : 'Assign Homework'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Title" error={errors.title?.message} {...register('title')} required />
          <Textarea label="Description" error={errors.description?.message} {...register('description')} rows={3} required />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {classes.length > 0 ? (
              <Select
                value={matchedClass?.gradeLabel || undefined}
                onValueChange={(v) => {
                  const cls = classes.find((c) => c.gradeLabel === v)
                  setValue('class', v)
                  setValue('section', cls?.sections?.[0]?.name ?? 'A')
                  setValue('subject', '')
                  setValue('teacherId', '')
                  setValue('teacherName', '')
                }}
              >
                <SelectTrigger label="Class"><SelectValue placeholder="Select class" /></SelectTrigger>
                <SelectContent>
                  {classes.map((c) => <SelectItem key={c.id} value={c.gradeLabel}>{c.gradeLabel}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <Input label="Class" {...register('class')} required />
            )}
            {configuredSections.length > 0 ? (
              <Select
                value={sectionVal || undefined}
                onValueChange={(v) => {
                  setValue('section', v)
                  setValue('subject', '')
                  setValue('teacherId', '')
                  setValue('teacherName', '')
                }}
              >
                <SelectTrigger label="Section"><SelectValue placeholder="Select section" /></SelectTrigger>
                <SelectContent>
                  {configuredSections.map((s) => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <Input label="Section" {...register('section')} required />
            )}
            {classes.length > 0 ? (
              <ConnectedSubjectSelect
                academicYear={matchedClass?.academicYear}
                classId={matchedClass?.id}
                className={classVal}
                sectionName={sectionVal}
                value={subjectVal}
                onChange={(name) => {
                  setValue('subject', name)
                  setValue('teacherId', '')
                  setValue('teacherName', '')
                }}
              />
            ) : (
              <Input label="Subject" {...register('subject')} required />
            )}
          </div>
          {classes.length > 0 ? (
            <ConnectedTeacherSelect
              roleFilter="subject_teacher"
              academicYear={matchedClass?.academicYear}
              classId={matchedClass?.id}
              className={classVal}
              sectionName={sectionVal}
              subject={subjectVal}
              value={teacherId}
              onChange={(id, name) => {
                setValue('teacherId', id)
                setValue('teacherName', name)
              }}
            />
          ) : (
            <Select value={teacherId} onValueChange={(v) => setValue('teacherId', v)}>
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
              <SelectItem value="assigned">Assigned</SelectItem>
              <SelectItem value="submitted">Submitted</SelectItem>
              <SelectItem value="graded">Graded</SelectItem>
              <SelectItem value="overdue">Overdue</SelectItem>
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isLoading}>{homework ? 'Update' : 'Assign'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
