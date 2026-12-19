import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Role } from '@/types/auth'
import type { ManagedUser } from '../types'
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

import {
  emailField,
  optionalPhoneField,
  requiredText,
} from '@/utils/formValidation'

const schema = z.object({
  firstName: requiredText('First name'),
  lastName: requiredText('Last name'),
  email: emailField(),
  phone: optionalPhoneField(),
  roleId: z.string().min(1, 'Role is required'),
  isActive: z.boolean(),
})

type FormData = z.infer<typeof schema>

interface UserFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user?: ManagedUser | null
  roles: Role[]
  tenantId: string
  schoolId?: string
  schoolName?: string
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  roles,
  tenantId,
  schoolId,
  schoolName,
  onSubmit,
  isLoading,
}: UserFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: '', lastName: '', email: '', phone: '',
      roleId: roles[0]?.id ?? '', isActive: true,
    },
  })

  const roleId = watch('roleId')
  const isActive = watch('isActive')

  useEffect(() => {
    if (user) {
      reset({
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone ?? '',
        roleId: user.roleId,
        isActive: user.isActive,
      })
    } else {
      reset({
        firstName: '', lastName: '', email: '', phone: '',
        roleId: roles[0]?.id ?? '', isActive: true,
      })
    }
  }, [user, open, roles, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{user ? 'Edit User' : 'Add User'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="First Name" error={errors.firstName?.message} {...register('firstName')} required />
            <Input label="Last Name" error={errors.lastName?.message} {...register('lastName')} required />
          </div>
          <Input
            label="Email"
            type="email"
            error={errors.email?.message}
            {...register('email')}
            required
            disabled={!!user}
          />
          <Input label="Phone" error={errors.phone?.message} {...register('phone')} />
          <div>
            <label className="block text-sm font-medium mb-1.5">Role</label>
            <Select value={roleId} onValueChange={(v) => setValue('roleId', v)}>
              <SelectTrigger error={errors.roleId?.message}>
                <SelectValue placeholder="Select role" />
              </SelectTrigger>
              <SelectContent>
                {roles.map((r) => (
                  <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {schoolName && (
            <p className="text-xs text-[var(--color-muted)]">School: {schoolName}</p>
          )}
          <Switch label="Active" checked={isActive} onCheckedChange={(v) => setValue('isActive', v)} />
          <input type="hidden" value={tenantId} />
          <input type="hidden" value={schoolId} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{user ? 'Save Changes' : 'Add User'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
