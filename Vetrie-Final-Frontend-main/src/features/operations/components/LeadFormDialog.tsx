import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Lead, LeadStatus, LeadSource } from '../types/crm'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

import { emailField, phoneField, requiredText } from '@/utils/formValidation'

const schema = z.object({
  name: requiredText('Name'),
  email: emailField(),
  phone: phoneField(),
  source: z.enum(['website', 'referral', 'walk_in', 'campaign', 'social']),
  status: z.enum(['new', 'contacted', 'qualified', 'converted', 'lost']),
  interestedClass: z.string().optional(),
  assignedTo: z.string().optional(),
  followUpDate: z.string().optional(),
  notes: z.string().optional(),
})

type FormData = z.infer<typeof schema>

interface LeadFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  lead?: Lead | null
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function LeadFormDialog({ open, onOpenChange, lead, onSubmit, isLoading }: LeadFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', phone: '', source: 'website', status: 'new' },
  })

  const source = watch('source')
  const status = watch('status')

  useEffect(() => {
    if (lead) {
      reset({
        name: lead.name, email: lead.email, phone: lead.phone,
        source: lead.source, status: lead.status,
        interestedClass: lead.interestedClass ?? '',
        assignedTo: lead.assignedTo ?? '',
        followUpDate: lead.followUpDate ?? '',
        notes: lead.notes ?? '',
      })
    } else {
      reset({
        name: '', email: '', phone: '', source: 'website', status: 'new',
        interestedClass: '', assignedTo: 'CRM Executive', followUpDate: '', notes: '',
      })
    }
  }, [lead, open, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{lead ? 'Edit Lead' : 'New Lead'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Name" error={errors.name?.message} {...register('name')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Email" type="email" error={errors.email?.message} {...register('email')} required />
            <Input label="Phone" error={errors.phone?.message} {...register('phone')} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Source</label>
              <Select value={source} onValueChange={(v) => setValue('source', v as LeadSource)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="website">Website</SelectItem>
                  <SelectItem value="referral">Referral</SelectItem>
                  <SelectItem value="walk_in">Walk-in</SelectItem>
                  <SelectItem value="campaign">Campaign</SelectItem>
                  <SelectItem value="social">Social</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Input label="Interested Class" {...register('interestedClass')} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Status</label>
              <Select value={status} onValueChange={(v) => setValue('status', v as LeadStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="contacted">Contacted</SelectItem>
                  <SelectItem value="qualified">Qualified</SelectItem>
                  <SelectItem value="converted">Converted</SelectItem>
                  <SelectItem value="lost">Lost</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Input label="Follow-up Date" type="date" {...register('followUpDate')} />
          </div>
          <Input label="Assigned To" {...register('assignedTo')} />
          <Textarea label="Notes" {...register('notes')} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{lead ? 'Save' : 'Create Lead'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
