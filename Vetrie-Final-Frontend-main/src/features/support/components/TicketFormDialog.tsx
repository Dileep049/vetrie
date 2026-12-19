import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  subject: z.string().min(3),
  description: z.string().min(10),
  category: z.enum(['technical', 'billing', 'academic', 'general', 'feature_request']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
})

type FormData = z.infer<typeof schema>

interface TicketFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function TicketFormDialog({ open, onOpenChange, onSubmit, isLoading }: TicketFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      subject: '', description: '', category: 'general', priority: 'medium',
    },
  })

  const category = watch('category')
  const priority = watch('priority')

  useEffect(() => {
    if (open) reset({ subject: '', description: '', category: 'general', priority: 'medium' })
  }, [open, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>New Support Ticket</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Subject" {...register('subject')} required />
          <Textarea label="Description" {...register('description')} rows={4} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select value={category} onValueChange={(v) => setValue('category', v as FormData['category'])}>
              <SelectTrigger label="Category"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="technical">Technical</SelectItem>
                <SelectItem value="billing">Billing</SelectItem>
                <SelectItem value="academic">Academic</SelectItem>
                <SelectItem value="general">General</SelectItem>
                <SelectItem value="feature_request">Feature Request</SelectItem>
              </SelectContent>
            </Select>
            <Select value={priority} onValueChange={(v) => setValue('priority', v as FormData['priority'])}>
              <SelectTrigger label="Priority"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isLoading}>Submit Ticket</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
