import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Subscription, SubscriptionStatus, BillingCycle } from '../types'
import type { School, Plan } from '../types'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  Button,
  Input,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Switch,
} from '@/components/ui'

const schema = z.object({
  schoolId: z.string().min(1, 'School is required'),
  planId: z.string().min(1, 'Plan is required'),
  status: z.enum(['active', 'trial', 'expired', 'cancelled', 'suspended']),
  billingCycle: z.enum(['monthly', 'quarterly', 'yearly']),
  amount: z.number().min(0),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  autoRenew: z.boolean(),
  paymentMethod: z.string().optional(),
})

type FormData = z.infer<typeof schema>

interface SubscriptionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  subscription?: Subscription | null
  schools: School[]
  plans: Plan[]
  onSubmit: (data: FormData & { tenantId: string }) => void
  isLoading?: boolean
}

export function SubscriptionFormDialog({
  open,
  onOpenChange,
  subscription,
  schools,
  plans,
  onSubmit,
  isLoading,
}: SubscriptionFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      schoolId: '', planId: '', status: 'trial',
      billingCycle: 'monthly', amount: 0,
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
      autoRenew: true, paymentMethod: '',
    },
  })

  const schoolId = watch('schoolId')
  const planId = watch('planId')
  const status = watch('status')
  const billingCycle = watch('billingCycle')
  const autoRenew = watch('autoRenew')

  useEffect(() => {
    if (planId && !subscription) {
      const plan = plans.find((p) => p.id === planId)
      if (plan) {
        setValue('amount', plan.price)
        setValue('billingCycle', plan.billingCycle)
      }
    }
  }, [planId, plans, subscription, setValue])

  useEffect(() => {
    if (subscription) {
      reset({
        schoolId: subscription.schoolId,
        planId: subscription.planId,
        status: subscription.status,
        billingCycle: subscription.billingCycle,
        amount: subscription.amount,
        startDate: subscription.startDate.split('T')[0],
        endDate: subscription.endDate.split('T')[0],
        autoRenew: subscription.autoRenew,
        paymentMethod: subscription.paymentMethod ?? '',
      })
    } else {
      reset({
        schoolId: schools[0]?.id ?? '',
        planId: plans[0]?.id ?? '',
        status: 'trial',
        billingCycle: 'monthly',
        amount: plans[0]?.price ?? 0,
        startDate: new Date().toISOString().split('T')[0],
        endDate: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
        autoRenew: true,
        paymentMethod: '',
      })
    }
  }, [subscription, open, schools, plans, reset])

  const handleFormSubmit = (data: FormData) => {
    const school = schools.find((s) => s.id === data.schoolId)
    if (!school) return
    onSubmit({ ...data, tenantId: school.tenantId })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{subscription ? 'Edit Subscription' : 'New Subscription'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">School</label>
            <Select value={schoolId} onValueChange={(v) => setValue('schoolId', v)}>
              <SelectTrigger error={errors.schoolId?.message}>
                <SelectValue placeholder="Select school" />
              </SelectTrigger>
              <SelectContent>
                {schools.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Plan</label>
            <Select value={planId} onValueChange={(v) => setValue('planId', v)}>
              <SelectTrigger error={errors.planId?.message}>
                <SelectValue placeholder="Select plan" />
              </SelectTrigger>
              <SelectContent>
                {plans.filter((p) => p.isActive).map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name} — ₹{p.price.toLocaleString('en-IN')}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Status</label>
              <Select value={status} onValueChange={(v) => setValue('status', v as SubscriptionStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['active', 'trial', 'expired', 'cancelled', 'suspended'] as SubscriptionStatus[]).map((s) => (
                    <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Billing</label>
              <Select value={billingCycle} onValueChange={(v) => setValue('billingCycle', v as BillingCycle)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['monthly', 'quarterly', 'yearly'] as BillingCycle[]).map((b) => (
                    <SelectItem key={b} value={b} className="capitalize">{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <Input label="Amount (INR)" type="number" error={errors.amount?.message} {...register('amount', { valueAsNumber: true })} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Start Date" type="date" error={errors.startDate?.message} {...register('startDate')} />
            <Input label="End Date" type="date" error={errors.endDate?.message} {...register('endDate')} />
          </div>
          <Input label="Payment Method" placeholder="UPI, Bank Transfer..." {...register('paymentMethod')} />
          <Switch label="Auto Renew" checked={autoRenew} onCheckedChange={(v) => setValue('autoRenew', v)} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{subscription ? 'Save Changes' : 'Create Subscription'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
