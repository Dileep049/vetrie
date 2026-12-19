import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { FeeStructure, FeeStructureStatus } from '../types/fees'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  name: z.string().min(2),
  class: z.string().min(1),
  amount: z.number().min(1),
  academicYear: z.string().min(4),
  dueDate: z.string().min(1),
  status: z.enum(['active', 'inactive']),
})

type FormData = z.infer<typeof schema>

interface FeeStructureFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  feeStructure?: FeeStructure | null
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function FeeStructureFormDialog({ open, onOpenChange, feeStructure, onSubmit, isLoading }: FeeStructureFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', class: '10', amount: 0, academicYear: '2025-26', status: 'active', dueDate: '' },
  })

  const status = watch('status')

  useEffect(() => {
    if (feeStructure) {
      reset({
        name: feeStructure.name, class: feeStructure.class, amount: feeStructure.amount,
        academicYear: feeStructure.academicYear, dueDate: feeStructure.dueDate, status: feeStructure.status,
      })
    } else {
      reset({ name: '', class: '10', amount: 0, academicYear: '2025-26', status: 'active', dueDate: '' })
    }
  }, [feeStructure, open, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{feeStructure ? 'Edit Fee Structure' : 'New Fee Structure'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Fee Name" error={errors.name?.message} {...register('name')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Class" error={errors.class?.message} {...register('class')} required />
            <Input label="Amount (₹)" type="number" error={errors.amount?.message} {...register('amount', { valueAsNumber: true })} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Academic Year" error={errors.academicYear?.message} {...register('academicYear')} required />
            <Input label="Due Date" type="date" error={errors.dueDate?.message} {...register('dueDate')} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Status</label>
            <Select value={status} onValueChange={(v) => setValue('status', v as FeeStructureStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{feeStructure ? 'Save' : 'Create'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
