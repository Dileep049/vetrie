import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { ExamResult } from '../types/results'
import type { Exam } from '../types/exams'
import type { Student } from '@/features/school/types/student'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  examId: z.string().min(1),
  studentId: z.string().min(1),
  marksObtained: z.number().min(0),
  maxMarks: z.number().min(1),
  grade: z.string().min(1),
  status: z.enum(['draft', 'published', 'withheld']),
  remarks: z.string().optional(),
})

type FormData = z.infer<typeof schema>

interface ResultFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  result?: ExamResult | null
  exams: Exam[]
  students: Student[]
  onSubmit: (data: FormData & {
    examTitle: string
    subject: string
    class: string
    section: string
    studentName: string
    rollNumber: string
    percentage: number
  }) => void
  isLoading?: boolean
}

function calcGrade(pct: number): string {
  if (pct >= 90) return 'A'
  if (pct >= 80) return 'B+'
  if (pct >= 70) return 'B'
  if (pct >= 60) return 'C'
  if (pct >= 50) return 'D'
  return 'F'
}

export function ResultFormDialog({
  open, onOpenChange, result, exams, students, onSubmit, isLoading,
}: ResultFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      examId: '', studentId: '', marksObtained: 0, maxMarks: 50,
      grade: 'A', status: 'draft',
    },
  })

  const examId = watch('examId')
  const studentId = watch('studentId')
  const marksObtained = watch('marksObtained')
  const maxMarks = watch('maxMarks')
  const status = watch('status')

  useEffect(() => {
    if (result) {
      reset({
        examId: result.examId, studentId: result.studentId,
        marksObtained: result.marksObtained, maxMarks: result.maxMarks,
        grade: result.grade, status: result.status, remarks: result.remarks,
      })
    } else {
      reset({
        examId: exams[0]?.id ?? '', studentId: students[0]?.id ?? '',
        marksObtained: 0, maxMarks: exams[0]?.maxMarks ?? 50,
        grade: 'A', status: 'draft',
      })
    }
  }, [result, open, reset, exams, students])

  const filteredStudents = exams.length
    ? students.filter((s) => {
        const exam = exams.find((e) => e.id === examId)
        if (!exam) return true
        return (
          s.class.trim().toLowerCase() === exam.class.trim().toLowerCase() &&
          (!exam.section || s.section.trim().toLowerCase() === exam.section.trim().toLowerCase())
        )
      })
    : students
  const displayedStudents = filteredStudents.length > 0 ? filteredStudents : students

  useEffect(() => {
    const exam = exams.find((e) => e.id === examId)
    if (exam) {
      setValue('maxMarks', exam.maxMarks)
      if (!result) {
        const match = students.find(
          (s) =>
            s.class.trim().toLowerCase() === exam.class.trim().toLowerCase() &&
            (!exam.section || s.section.trim().toLowerCase() === exam.section.trim().toLowerCase()),
        )
        if (match) setValue('studentId', match.id)
      }
    }
  }, [examId, exams, students, result, setValue])

  useEffect(() => {
    const pct = maxMarks > 0 ? Math.round((marksObtained / maxMarks) * 100) : 0
    setValue('grade', calcGrade(pct))
  }, [marksObtained, maxMarks, setValue])

  const handleFormSubmit = (data: FormData) => {
    const exam = exams.find((e) => e.id === data.examId)
    const student = students.find((s) => s.id === data.studentId)
    if (!exam || !student) return
    const percentage = Math.round((data.marksObtained / data.maxMarks) * 100)
    onSubmit({
      ...data,
      examTitle: exam.title,
      subject: exam.subject,
      class: exam.class,
      section: exam.section,
      studentName: `${student.firstName} ${student.lastName}`,
      rollNumber: student.rollNumber,
      percentage,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{result ? 'Edit Result' : 'Add Result'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          <Select value={examId} onValueChange={(v) => setValue('examId', v)}>
            <SelectTrigger label="Exam"><SelectValue placeholder="Select exam" /></SelectTrigger>
            <SelectContent>
              {exams.map((e) => <SelectItem key={e.id} value={e.id}>{e.title}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={studentId} onValueChange={(v) => setValue('studentId', v)}>
            <SelectTrigger label="Student"><SelectValue placeholder="Select student" /></SelectTrigger>
            <SelectContent>
              {displayedStudents.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.firstName} {s.lastName} ({s.class}-{s.section} · {s.rollNumber})</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input label="Marks" type="number" {...register('marksObtained', { valueAsNumber: true })} required />
            <Input label="Max Marks" type="number" {...register('maxMarks', { valueAsNumber: true })} required />
            <Input label="Grade" {...register('grade')} readOnly />
          </div>
          <Select value={status} onValueChange={(v) => setValue('status', v as FormData['status'])}>
            <SelectTrigger label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="withheld">Withheld</SelectItem>
            </SelectContent>
          </Select>
          <Textarea label="Remarks" {...register('remarks')} rows={2} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isLoading}>{result ? 'Update' : 'Add'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
