import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Parent, ParentRelation, ParentStatus } from '../types/parent'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

import {
  emailField,
  phoneField,
  pincodeField,
  requiredText,
} from '@/utils/formValidation'

const schema = z.object({
  firstName: requiredText('First name'),
  lastName: requiredText('Last name'),
  email: emailField(),
  phone: phoneField(),
  relation: z.enum(['father', 'mother', 'guardian']),
  occupation: requiredText('Occupation'),
  address: requiredText('Address', 3),
  city: requiredText('City'),
  state: requiredText('State'),
  pincode: pincodeField(),
  status: z.enum(['active', 'inactive']),
})

type FormData = z.infer<typeof schema>

interface ParentFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  parent?: Parent | null
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function ParentFormDialog({ open, onOpenChange, parent, onSubmit, isLoading }: ParentFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: '', lastName: '', email: '', phone: '',
      relation: 'father', status: 'active',
      address: '', city: 'Bangalore', state: 'Karnataka', pincode: '',
    },
  })

  const relation = watch('relation')
  const status = watch('status')

  useEffect(() => {
    if (parent) {
      reset({
        firstName: parent.firstName,
        lastName: parent.lastName,
        email: parent.email,
        phone: parent.phone,
        relation: parent.relation,
        occupation: parent.occupation ?? '',
        address: parent.address,
        city: parent.city,
        state: parent.state,
        pincode: parent.pincode,
        status: parent.status,
      })
    } else {
      reset({
        firstName: '', lastName: '', email: '', phone: '',
        relation: 'father', status: 'active',
        address: '', city: 'Bangalore', state: 'Karnataka', pincode: '',
      })
    }
  }, [parent, open, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{parent ? 'Edit Parent' : 'Add Parent'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="First Name" error={errors.firstName?.message} {...register('firstName')} required />
            <Input label="Last Name" error={errors.lastName?.message} {...register('lastName')} required />
          </div>
          <Input label="Email" type="email" error={errors.email?.message} {...register('email')} required />
          <Input label="Phone" error={errors.phone?.message} {...register('phone')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Relation</label>
              <Select value={relation} onValueChange={(v) => setValue('relation', v as ParentRelation)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="father">Father</SelectItem>
                  <SelectItem value="mother">Mother</SelectItem>
                  <SelectItem value="guardian">Guardian</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Status</label>
              <Select value={status} onValueChange={(v) => setValue('status', v as ParentStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Input label="Occupation" error={errors.occupation?.message} {...register('occupation')} required />
          <Input label="Address" error={errors.address?.message} {...register('address')} required />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="City" error={errors.city?.message} {...register('city')} required />
            <Input label="State" error={errors.state?.message} {...register('state')} required />
            <Input label="Pincode" error={errors.pincode?.message} {...register('pincode')} required />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{parent ? 'Save' : 'Add Parent'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
