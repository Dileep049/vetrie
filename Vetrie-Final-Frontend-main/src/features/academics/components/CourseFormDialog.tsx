import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { LMSCourse, CourseStatus } from '../types/lms'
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
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function CourseFormDialog({
  open, onOpenChange, course, teachers, onSubmit, isLoading,
}: CourseFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '', description: '', subject: '', class: '10', section: 'A',
      teacherId: '', teacherName: '', status: 'draft', chaptersCount: 0, durationMinutes: 0,
    },
  })

  const teacherId = watch('teacherId')
  const status = watch('status')

  useEffect(() => {
    if (course) {
      reset({
        title: course.title, description: course.description, subject: course.subject,
        class: course.class, section: course.section,
        teacherId: course.teacherId, teacherName: course.teacherName,
        status: course.status, chaptersCount: course.chaptersCount,
        durationMinutes: course.durationMinutes,
      })
    } else {
      reset({
        title: '', description: '', subject: '', class: '10', section: 'A',
        teacherId: teachers[0]?.id ?? '', teacherName: teachers[0]?.name ?? '',
        status: 'draft', chaptersCount: 0, durationMinutes: 0,
      })
    }
  }, [course, open, reset, teachers])

  useEffect(() => {
    const teacher = teachers.find((t) => t.id === teacherId)
    if (teacher) setValue('teacherName', teacher.name)
  }, [teacherId, teachers, setValue])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{course ? 'Edit Course' : 'New Course'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Course Title" error={errors.title?.message} {...register('title')} required />
          <Textarea label="Description" error={errors.description?.message} {...register('description')} required />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Subject" error={errors.subject?.message} {...register('subject')} required />
            <Input label="Class" error={errors.class?.message} {...register('class')} required />
            <Input label="Section" error={errors.section?.message} {...register('section')} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Teacher</label>
            <Select value={teacherId} onValueChange={(v) => setValue('teacherId', v)}>
              <SelectTrigger><SelectValue placeholder="Select teacher" /></SelectTrigger>
              <SelectContent>
                {teachers.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Status</label>
            <Select value={status} onValueChange={(v) => setValue('status', v as CourseStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="published">Published</SelectItem>
                <SelectItem value="archived">Archived</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Chapters" type="number" {...register('chaptersCount', { valueAsNumber: true })} />
            <Input label="Duration (minutes)" type="number" {...register('durationMinutes', { valueAsNumber: true })} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{course ? 'Save' : 'Create Course'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
