import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { JobPosting, JobStatus } from '../types/hrms'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  title: z.string().min(2),
  department: z.string().min(2),
  description: z.string().min(10),
  positions: z.number().min(1),
  status: z.enum(['open', 'closed', 'on_hold']),
  postedAt: z.string().min(1),
  closingDate: z.string().optional(),
})

type FormData = z.infer<typeof schema>

interface JobFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  job?: JobPosting | null
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function JobFormDialog({ open, onOpenChange, job, onSubmit, isLoading }: JobFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { title: '', department: '', description: '', positions: 1, status: 'open', postedAt: '' },
  })

  const status = watch('status')

  useEffect(() => {
    if (job) {
      reset({
        title: job.title, department: job.department, description: job.description,
        positions: job.positions, status: job.status,
        postedAt: job.postedAt.split('T')[0],
        closingDate: job.closingDate ?? '',
      })
    } else {
      reset({
        title: '', department: 'Academics', description: '', positions: 1,
        status: 'open', postedAt: new Date().toISOString().split('T')[0], closingDate: '',
      })
    }
  }, [job, open, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{job ? 'Edit Job Posting' : 'New Job Posting'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Job Title" error={errors.title?.message} {...register('title')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Department" error={errors.department?.message} {...register('department')} required />
            <Input label="Positions" type="number" error={errors.positions?.message} {...register('positions', { valueAsNumber: true })} required />
          </div>
          <Textarea label="Description" error={errors.description?.message} {...register('description')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Posted Date" type="date" error={errors.postedAt?.message} {...register('postedAt')} required />
            <Input label="Closing Date" type="date" {...register('closingDate')} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Status</label>
            <Select value={status} onValueChange={(v) => setValue('status', v as JobStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="on_hold">On Hold</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{job ? 'Save' : 'Post Job'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
