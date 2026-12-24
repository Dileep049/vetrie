import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Exam } from '../types/exams'
import { useSchoolClasses } from '@/features/school/hooks/useSchool'
import {
  ConnectedSubjectSelect,
  ConnectedTeacherSelect,
} from '@/features/school/components/ConnectedAcademicSelectors'
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  title: z.string().min(2),
  subject: z.string().min(2),
  examType: z.enum(['unit_test', 'mid_term', 'final', 'practical', 'oral']),
  class: z.string().min(1),
  section: z.string().min(1),
  examDate: z.string().min(1),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  maxMarks: z.number().min(1),
  room: z.string().optional(),
  teacherId: z.string().min(1),
  teacherName: z.string().min(2),
  status: z.enum(['scheduled', 'ongoing', 'completed', 'cancelled']),
  instructions: z.string().optional(),
})

type FormData = z.infer<typeof schema>

interface ExamFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  exam?: Exam | null
  teachers: { id: string; name: string }[]
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function ExamFormDialog({
  open, onOpenChange, exam, teachers, onSubmit, isLoading,
}: ExamFormDialogProps) {
  const { data: classesData } = useSchoolClasses({ limit: 100, status: 'active' })
  const classes = useMemo(() => classesData?.data ?? [], [classesData?.data])

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '', subject: '', examType: 'unit_test', class: '10', section: 'A',
      examDate: '', startTime: '09:00', endTime: '11:00', maxMarks: 50,
      teacherId: '', teacherName: '', status: 'scheduled',
    },
  })

  const classVal = watch('class')
  const sectionVal = watch('section')
  const subjectVal = watch('subject')
  const teacherId = watch('teacherId')
  const examType = watch('examType')
  const status = watch('status')

  const matchedClass = useMemo(
    () => classes.find((c) => c.gradeLabel === classVal || c.id === classVal),
    [classes, classVal],
  )
  const configuredSections = matchedClass?.sections ?? []

  useEffect(() => {
    if (exam) {
      reset({
        title: exam.title, subject: exam.subject, examType: exam.examType,
        class: exam.class, section: exam.section, examDate: exam.examDate,
        startTime: exam.startTime, endTime: exam.endTime, maxMarks: exam.maxMarks,
        room: exam.room, teacherId: exam.teacherId, teacherName: exam.teacherName,
        status: exam.status, instructions: exam.instructions,
      })
    } else {
      reset({
        title: '', subject: '', examType: 'unit_test', class: '10', section: 'A',
        examDate: '', startTime: '09:00', endTime: '11:00', maxMarks: 50,
        teacherId: teachers[0]?.id ?? '', teacherName: teachers[0]?.name ?? '',
        status: 'scheduled',
      })
    }
  }, [exam, open, reset, teachers])

  useEffect(() => {
    const teacher = teachers.find((t) => t.id === teacherId)
    if (teacher) setValue('teacherName', teacher.name)
  }, [teacherId, teachers, setValue])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader module="exam">
          <DialogTitle>{exam ? 'Edit Exam' : 'Schedule Exam'}</DialogTitle>
          <DialogDescription>
            {exam
              ? 'Update examination timing, room, and invigilator details.'
              : 'Configure examination schedule, marks, and class assignment.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Title" error={errors.title?.message} {...register('title')} required />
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
            <Input label="Max Marks" type="number" {...register('maxMarks', { valueAsNumber: true })} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <Input label="Subject" error={errors.subject?.message} {...register('subject')} required />
            )}
            <Select value={examType} onValueChange={(v) => setValue('examType', v as FormData['examType'])}>
              <SelectTrigger label="Type"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="unit_test">Unit Test</SelectItem>
                <SelectItem value="mid_term">Mid Term</SelectItem>
                <SelectItem value="final">Final</SelectItem>
                <SelectItem value="practical">Practical</SelectItem>
                <SelectItem value="oral">Oral</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input label="Date" type="date" {...register('examDate')} required />
            <Input label="Start" type="time" {...register('startTime')} required />
            <Input label="End" type="time" {...register('endTime')} required />
          </div>
          <Input label="Room" {...register('room')} />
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
              <SelectTrigger label="Teacher"><SelectValue placeholder="Select teacher" /></SelectTrigger>
              <SelectContent>
                {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Select value={status} onValueChange={(v) => setValue('status', v as FormData['status'])}>
            <SelectTrigger label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="ongoing">Ongoing</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
          <Textarea label="Instructions" {...register('instructions')} rows={3} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isLoading}>{exam ? 'Update' : 'Schedule'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
