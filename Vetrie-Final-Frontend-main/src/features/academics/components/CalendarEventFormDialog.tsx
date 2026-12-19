import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { CalendarEvent, CalendarEventType } from '../types/calendar'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea, Switch,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  title: z.string().min(2),
  description: z.string().optional(),
  type: z.enum(['holiday', 'exam', 'meeting', 'event', 'sports', 'other']),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  allDay: z.boolean(),
  location: z.string().optional(),
  class: z.string().optional(),
  color: z.string().optional(),
})

type FormData = z.infer<typeof schema>

interface CalendarEventFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  event?: CalendarEvent | null
  defaultDate?: string
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function CalendarEventFormDialog({
  open, onOpenChange, event, defaultDate, onSubmit, isLoading,
}: CalendarEventFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '', type: 'event', startDate: '', endDate: '', allDay: true,
      description: '', location: '', class: '', color: '#69F0EC',
    },
  })

  const type = watch('type')
  const allDay = watch('allDay')

  useEffect(() => {
    if (event) {
      reset({
        title: event.title,
        description: event.description ?? '',
        type: event.type,
        startDate: event.startDate,
        endDate: event.endDate,
        allDay: event.allDay,
        location: event.location ?? '',
        class: event.class ?? '',
        color: event.color ?? '#69F0EC',
      })
    } else {
      const date = defaultDate ?? new Date().toISOString().split('T')[0]
      reset({
        title: '', type: 'event', startDate: date, endDate: date, allDay: true,
        description: '', location: '', class: '', color: '#69F0EC',
      })
    }
  }, [event, open, reset, defaultDate])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{event ? 'Edit Event' : 'New Event'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Title" error={errors.title?.message} {...register('title')} required />
          <div>
            <label className="block text-sm font-medium mb-1.5">Type</label>
            <Select value={type} onValueChange={(v) => setValue('type', v as CalendarEventType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="holiday">Holiday</SelectItem>
                <SelectItem value="exam">Exam</SelectItem>
                <SelectItem value="meeting">Meeting</SelectItem>
                <SelectItem value="event">Event</SelectItem>
                <SelectItem value="sports">Sports</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Start Date" type="date" error={errors.startDate?.message} {...register('startDate')} required />
            <Input label="End Date" type="date" error={errors.endDate?.message} {...register('endDate')} required />
          </div>
          <div className="flex items-center gap-3">
            <Switch checked={allDay} onCheckedChange={(v) => setValue('allDay', v)} />
            <span className="text-sm">All day event</span>
          </div>
          <Input label="Location" {...register('location')} />
          <Input label="Class (optional)" {...register('class')} />
          <Textarea label="Description" {...register('description')} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{event ? 'Save' : 'Create Event'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
