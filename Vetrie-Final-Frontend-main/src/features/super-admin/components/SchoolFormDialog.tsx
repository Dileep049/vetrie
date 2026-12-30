import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { School, SchoolStatus, Tenant } from '../types'
import { superAdminService } from '../services/superAdminService'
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
} from '@/components/ui'

const schema = z.object({
  tenantId: z.string().min(1, 'Tenant is required'),
  name: z.string().min(2, 'Name is required'),
  code: z.string().min(2, 'School code is required'),
  email: z.string().email('Valid email required'),
  phone: z.string().min(10, 'Phone is required'),
  address: z.string().min(5, 'Address is required'),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  country: z.string().min(2, 'Country is required'),
  pincode: z.string(),
  principalName: z.string().min(2, 'Principal name is required'),
  status: z.enum(['active', 'inactive', 'pending', 'suspended']),
  board: z.string().optional(),
  establishedYear: z.number().optional(),
})

type FormData = z.infer<typeof schema>

interface SchoolFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  school?: School | null
  tenants: Tenant[]
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function SchoolFormDialog({ open, onOpenChange, school, tenants, onSubmit, isLoading }: SchoolFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      tenantId: '', name: '', code: '', email: '', phone: '',
      address: '', city: '', state: '', country: 'India', pincode: '',
      principalName: '', status: 'pending', board: '', establishedYear: undefined,
    },
  })

  const tenantId = watch('tenantId')
  const schoolName = watch('name')
  const status = watch('status')

  useEffect(() => {
    if (!open || school) return
    const t = setTimeout(() => {
      void superAdminService
        .previewSchoolCode(schoolName || '')
        .then((res) => {
          if (res?.schoolCode) setValue('code', res.schoolCode)
        })
        .catch(() => {})
    }, 240)
    return () => clearTimeout(t)
  }, [open, school, schoolName, setValue])

  useEffect(() => {
    if (school) {
      reset({
        tenantId: school.tenantId,
        name: school.name,
        code: school.code,
        email: school.email,
        phone: school.phone,
        address: school.address,
        city: school.city,
        state: school.state,
        country: school.country,
        pincode: school.pincode,
        principalName: school.principalName,
        status: school.status,
        board: school.board ?? '',
        establishedYear: school.establishedYear,
      })
    } else {
      reset({
        tenantId: tenants[0]?.id ?? '',
        name: '', code: '', email: '', phone: '',
        address: '', city: '', state: '', country: 'India', pincode: '',
        principalName: '', status: 'pending', board: '', establishedYear: undefined,
      })
    }
  }, [school, open, tenants, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{school ? 'Edit School' : 'Add School'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Tenant</label>
            <Select value={tenantId} onValueChange={(v) => setValue('tenantId', v)}>
              <SelectTrigger error={errors.tenantId?.message}>
                <SelectValue placeholder="Select tenant" />
              </SelectTrigger>
              <SelectContent>
                {tenants.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="School Name" error={errors.name?.message} {...register('name')} required />
            <Input
              label="School Code"
              error={errors.code?.message}
              readOnly={!school}
              className={!school ? 'bg-[#EDF6FA] font-mono font-bold' : undefined}
              {...register('code')}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Email" type="email" error={errors.email?.message} {...register('email')} required />
            <Input label="Phone" error={errors.phone?.message} {...register('phone')} required />
          </div>
          <Input label="Address" error={errors.address?.message} {...register('address')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="City" error={errors.city?.message} {...register('city')} required />
            <Input label="State" error={errors.state?.message} {...register('state')} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Country" error={errors.country?.message} {...register('country')} required />
            <Input label="Pincode" error={errors.pincode?.message} {...register('pincode')} />
          </div>
          <Input label="Principal Name" error={errors.principalName?.message} {...register('principalName')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Board" placeholder="CBSE, ICSE..." {...register('board')} />
            <Input label="Established Year" type="number" {...register('establishedYear', { valueAsNumber: true })} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Status</label>
            <Select value={status} onValueChange={(v) => setValue('status', v as SchoolStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(['active', 'pending', 'inactive', 'suspended'] as SchoolStatus[]).map((s) => (
                  <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{school ? 'Save Changes' : 'Add School'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
