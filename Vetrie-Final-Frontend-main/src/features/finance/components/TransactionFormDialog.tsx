import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { AccountTransaction, TransactionType, TransactionStatus, PaymentMethod } from '../types/accounts'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  type: z.enum(['income', 'expense']),
  category: z.string().min(2),
  description: z.string().min(3),
  amount: z.number().min(1),
  date: z.string().min(1),
  reference: z.string().optional(),
  paymentMethod: z.enum(['cash', 'bank_transfer', 'cheque', 'upi', 'card']).optional(),
  status: z.enum(['pending', 'completed', 'cancelled']),
})

type FormData = z.infer<typeof schema>

interface TransactionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  transaction?: AccountTransaction | null
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function TransactionFormDialog({ open, onOpenChange, transaction, onSubmit, isLoading }: TransactionFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { type: 'income', status: 'completed', amount: 0, date: '', category: '', description: '' },
  })

  const type = watch('type')
  const status = watch('status')
  const paymentMethod = watch('paymentMethod')

  useEffect(() => {
    if (transaction) {
      reset({
        type: transaction.type, category: transaction.category, description: transaction.description,
        amount: transaction.amount, date: transaction.date,
        reference: transaction.reference ?? '', paymentMethod: transaction.paymentMethod,
        status: transaction.status,
      })
    } else {
      reset({
        type: 'income', status: 'completed', amount: 0,
        date: new Date().toISOString().split('T')[0], category: '', description: '', reference: '',
      })
    }
  }, [transaction, open, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{transaction ? 'Edit Transaction' : 'New Transaction'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Type</label>
              <Select value={type} onValueChange={(v) => setValue('type', v as TransactionType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="income">Income</SelectItem>
                  <SelectItem value="expense">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Status</label>
              <Select value={status} onValueChange={(v) => setValue('status', v as TransactionStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Input label="Category" error={errors.category?.message} {...register('category')} required />
          <Textarea label="Description" error={errors.description?.message} {...register('description')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Amount (₹)" type="number" error={errors.amount?.message} {...register('amount', { valueAsNumber: true })} required />
            <Input label="Date" type="date" error={errors.date?.message} {...register('date')} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Reference" {...register('reference')} />
            <div>
              <label className="block text-sm font-medium mb-1.5">Payment Method</label>
              <Select value={paymentMethod ?? ''} onValueChange={(v) => setValue('paymentMethod', v as PaymentMethod)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{transaction ? 'Save' : 'Record'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
