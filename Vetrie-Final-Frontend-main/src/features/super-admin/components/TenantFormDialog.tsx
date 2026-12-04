import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Tenant } from '../types'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  Button,
  Input,
  Switch,
} from '@/components/ui'

const schema = z.object({
  name: z.string().min(2, 'Name is required'),
  slug: z.string().optional(),
  domain: z.string().optional(),
  contactEmail: z.string().email('Valid email required'),
  contactPhone: z.string().optional(),
  isActive: z.boolean(),
})

type FormData = z.infer<typeof schema>

interface TenantFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tenant?: Tenant | null
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function TenantFormDialog({ open, onOpenChange, tenant, onSubmit, isLoading }: TenantFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', slug: '', domain: '', contactEmail: '', contactPhone: '', isActive: true },
  })

  const isActive = watch('isActive')

  useEffect(() => {
    if (tenant) {
      reset({
        name: tenant.name,
        slug: tenant.slug,
        domain: tenant.domain ?? '',
        contactEmail: tenant.contactEmail,
        contactPhone: tenant.contactPhone ?? '',
        isActive: tenant.isActive,
      })
    } else {
      reset({ name: '', slug: '', domain: '', contactEmail: '', contactPhone: '', isActive: true })
    }
  }, [tenant, open, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{tenant ? 'Edit Tenant' : 'Create Tenant'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Organization Name" error={errors.name?.message} {...register('name')} required />
          <Input label="Slug" placeholder="auto-generated" hint="URL-friendly identifier" {...register('slug')} />
          <Input label="Domain" placeholder="school.vetrie.app" {...register('domain')} />
          <Input label="Contact Email" type="email" error={errors.contactEmail?.message} {...register('contactEmail')} required />
          <Input label="Contact Phone" {...register('contactPhone')} />
          <Switch
            label="Active"
            checked={isActive}
            onCheckedChange={(v) => setValue('isActive', v)}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{tenant ? 'Save Changes' : 'Create Tenant'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
