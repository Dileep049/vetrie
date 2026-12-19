import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'
import { HR_DEPARTMENTS, type HrRequisition } from '../types/requisition'

const schema = z.object({
  department: z.string().min(2),
  designation: z.string().min(2),
  positions: z.number().min(1),
  employmentType: z.enum(['teaching', 'non_teaching', 'admin']),
  justification: z.string().min(8, 'Explain why this hire is needed'),
  requiredByDate: z.string().optional(),
  qualificationRequired: z.string().optional(),
  experienceRequired: z.string().optional(),
  notes: z.string().optional(),
})

type FormData = z.infer<typeof schema>

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  requisition?: HrRequisition | null
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function HrRequisitionFormDialog({ open, onOpenChange, requisition, onSubmit, isLoading }: Props) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      department: 'Academics',
      designation: '',
      positions: 1,
      employmentType: 'teaching',
      justification: '',
    },
  })

  const department = watch('department')
  const employmentType = watch('employmentType')

  useEffect(() => {
    if (requisition) {
      reset({
        department: requisition.department,
        designation: requisition.designation,
        positions: requisition.positions,
        employmentType: requisition.employmentType,
        justification: requisition.justification,
        requiredByDate: requisition.requiredByDate?.slice(0, 10),
        qualificationRequired: requisition.qualificationRequired,
        experienceRequired: requisition.experienceRequired,
        notes: requisition.notes,
      })
    } else {
      reset({
        department: 'Academics',
        designation: '',
        positions: 1,
        employmentType: 'teaching',
        justification: '',
        requiredByDate: '',
        qualificationRequired: '',
        experienceRequired: '',
        notes: '',
      })
    }
  }, [requisition, open, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{requisition ? 'Edit Staff Requisition' : '1. HOD Raises Staff Requisition'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Department</label>
              <Select value={department} onValueChange={(v) => setValue('department', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {HR_DEPARTMENTS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Input label="Designation / Role" error={errors.designation?.message} {...register('designation')} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="No. of positions" type="number" error={errors.positions?.message} {...register('positions', { valueAsNumber: true })} required />
            <div>
              <label className="block text-sm font-medium mb-1.5">Employment type</label>
              <Select value={employmentType} onValueChange={(v) => setValue('employmentType', v as FormData['employmentType'])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="teaching">Teaching</SelectItem>
                  <SelectItem value="non_teaching">Non-teaching</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Textarea label="Justification" error={errors.justification?.message} {...register('justification')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Required by" type="date" {...register('requiredByDate')} />
            <Input label="Qualification required" {...register('qualificationRequired')} />
          </div>
          <Input label="Experience required" {...register('experienceRequired')} />
          <Textarea label="Notes" {...register('notes')} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isLoading}>{isLoading ? 'Saving…' : requisition ? 'Save' : 'Raise requisition'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
