import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { LeaveRequest } from '../types/hrms'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  staffId: z.string().min(1),
  staffName: z.string().min(2),
  leaveType: z.enum(['casual', 'sick', 'earned', 'unpaid', 'medical']),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  days: z.number().min(1),
  reason: z.string().min(3),
  status: z.enum(['pending', 'pending_manager', 'pending_hr', 'approved', 'rejected', 'cancelled']),
})

type FormData = z.infer<typeof schema>

interface LeaveFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  leave?: LeaveRequest | null
  staff: { id: string; name: string }[]
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function LeaveFormDialog({ open, onOpenChange, leave, staff, onSubmit, isLoading }: LeaveFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { staffId: '', staffName: '', leaveType: 'casual', status: 'pending', days: 1, reason: '' },
  })

  const staffId = watch('staffId')
  const leaveType = watch('leaveType')
  const status = watch('status')

  useEffect(() => {
    if (leave) {
      reset({
        staffId: leave.staffId, staffName: leave.staffName, leaveType: leave.leaveType,
        startDate: leave.startDate, endDate: leave.endDate, days: leave.days,
        reason: leave.reason, status: leave.status,
      })
    } else {
      reset({
        staffId: staff[0]?.id ?? '', staffName: staff[0]?.name ?? '',
        leaveType: 'casual', status: 'pending', days: 1, reason: '',
        startDate: '', endDate: '',
      })
    }
  }, [leave, open, reset, staff])

  useEffect(() => {
    const s = staff.find((x) => x.id === staffId)
    if (s) setValue('staffName', s.name)
  }, [staffId, staff, setValue])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{leave ? 'Edit Leave Request' : 'New Leave Request'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Employee</label>
            <Select value={staffId} onValueChange={(v) => setValue('staffId', v)}>
              <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
              <SelectContent>
                {staff.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Leave Type</label>
              <Select value={leaveType} onValueChange={(v) => setValue('leaveType', v as FormData['leaveType'])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="casual">Casual</SelectItem>
                  <SelectItem value="sick">Sick</SelectItem>
                  <SelectItem value="earned">Earned</SelectItem>
                  <SelectItem value="unpaid">Unpaid</SelectItem>
                  <SelectItem value="medical">Medical</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Input label="Days" type="number" error={errors.days?.message} {...register('days', { valueAsNumber: true })} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Start Date" type="date" error={errors.startDate?.message} {...register('startDate')} required />
            <Input label="End Date" type="date" error={errors.endDate?.message} {...register('endDate')} required />
          </div>
          <Textarea label="Reason" error={errors.reason?.message} {...register('reason')} required />
          {leave && (
            <div>
              <label className="block text-sm font-medium mb-1.5">Status</label>
              <Select value={status} onValueChange={(v) => setValue('status', v as FormData['status'])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="pending_manager">Pending Manager</SelectItem>
                  <SelectItem value="pending_hr">Pending HR</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{leave ? 'Save' : 'Submit'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
