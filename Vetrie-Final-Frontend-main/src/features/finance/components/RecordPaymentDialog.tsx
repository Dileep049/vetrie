import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { FeePayment, PaymentMethod } from '../types/fees'
import { formatCurrency } from '@/features/super-admin/utils/formatters'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  amount: z.number().min(1),
  paymentMethod: z.enum(['cash', 'bank_transfer', 'cheque', 'upi', 'card']),
})

type FormData = z.infer<typeof schema>

interface RecordPaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  payment?: FeePayment | null
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function RecordPaymentDialog({ open, onOpenChange, payment, onSubmit, isLoading }: RecordPaymentDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { amount: 0, paymentMethod: 'upi' },
  })

  const paymentMethod = watch('paymentMethod')

  useEffect(() => {
    if (payment) {
      reset({ amount: payment.dueAmount, paymentMethod: 'upi' })
    }
  }, [payment, open, reset])

  if (!payment) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Record Payment</DialogTitle>
        </DialogHeader>
        <div className="rounded-lg bg-[var(--color-muted)]/10 p-3 text-sm space-y-1 mb-2">
          <p><span className="text-[var(--color-muted)]">Student:</span> {payment.studentName}</p>
          <p><span className="text-[var(--color-muted)]">Fee:</span> {payment.feeName}</p>
          <p><span className="text-[var(--color-muted)]">Due:</span> {formatCurrency(payment.dueAmount)}</p>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Payment Amount (₹)" type="number" error={errors.amount?.message}
            {...register('amount', { valueAsNumber: true })} required />
          <div>
            <label className="block text-sm font-medium mb-1.5">Payment Method</label>
            <Select value={paymentMethod} onValueChange={(v) => setValue('paymentMethod', v as PaymentMethod)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                <SelectItem value="upi">UPI</SelectItem>
                <SelectItem value="cheque">Cheque</SelectItem>
                <SelectItem value="card">Card</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>Record Payment</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
