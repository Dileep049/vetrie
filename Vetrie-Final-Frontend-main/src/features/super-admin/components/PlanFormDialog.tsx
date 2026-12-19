import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Plan, BillingCycle, PlanTier } from '../types'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  Button,
  Input,
  Textarea,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Switch,
} from '@/components/ui'

const schema = z.object({
  name: z.string().min(2, 'Name is required'),
  tier: z.enum(['starter', 'professional', 'enterprise', 'custom']),
  description: z.string().min(10, 'Description is required'),
  price: z.number().min(0, 'Price must be positive'),
  billingCycle: z.enum(['monthly', 'quarterly', 'yearly']),
  maxStudents: z.number().min(1),
  maxStaff: z.number().min(1),
  maxStorage: z.number().min(1),
  features: z.string().min(1, 'Add at least one feature'),
  isActive: z.boolean(),
  isPopular: z.boolean().optional(),
})

type FormData = z.infer<typeof schema>

interface PlanFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  plan?: Plan | null
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function PlanFormDialog({ open, onOpenChange, plan, onSubmit, isLoading }: PlanFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '', tier: 'starter', description: '', price: 0,
      billingCycle: 'monthly', maxStudents: 500, maxStaff: 50, maxStorage: 10,
      features: '', isActive: true, isPopular: false,
    },
  })

  const tier = watch('tier')
  const billingCycle = watch('billingCycle')
  const isActive = watch('isActive')
  const isPopular = watch('isPopular')

  useEffect(() => {
    if (plan) {
      reset({
        name: plan.name,
        tier: plan.tier,
        description: plan.description,
        price: plan.price,
        billingCycle: plan.billingCycle,
        maxStudents: plan.maxStudents,
        maxStaff: plan.maxStaff,
        maxStorage: plan.maxStorage,
        features: plan.features.join('\n'),
        isActive: plan.isActive,
        isPopular: plan.isPopular ?? false,
      })
    } else {
      reset({
        name: '', tier: 'starter', description: '', price: 0,
        billingCycle: 'monthly', maxStudents: 500, maxStaff: 50, maxStorage: 10,
        features: '', isActive: true, isPopular: false,
      })
    }
  }, [plan, open, reset])

  const handleFormSubmit = (data: FormData) => {
    onSubmit(data)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{plan ? 'Edit Plan' : 'Create Plan'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          <Input label="Plan Name" error={errors.name?.message} {...register('name')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Tier</label>
              <Select value={tier} onValueChange={(v) => setValue('tier', v as PlanTier)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['starter', 'professional', 'enterprise', 'custom'] as PlanTier[]).map((t) => (
                    <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Billing Cycle</label>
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
          <Textarea label="Description" error={errors.description?.message} {...register('description')} required />
          <Input label="Price (INR)" type="number" error={errors.price?.message} {...register('price', { valueAsNumber: true })} required />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Max Students" type="number" {...register('maxStudents', { valueAsNumber: true })} />
            <Input label="Max Staff" type="number" {...register('maxStaff', { valueAsNumber: true })} />
            <Input label="Storage (GB)" type="number" {...register('maxStorage', { valueAsNumber: true })} />
          </div>
          <Textarea
            label="Features"
            hint="One feature per line"
            error={errors.features?.message}
            {...register('features')}
            required
          />
          <div className="flex gap-6">
            <Switch label="Active" checked={isActive} onCheckedChange={(v) => setValue('isActive', v)} />
            <Switch label="Popular" checked={isPopular} onCheckedChange={(v) => setValue('isPopular', v)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{plan ? 'Save Changes' : 'Create Plan'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
