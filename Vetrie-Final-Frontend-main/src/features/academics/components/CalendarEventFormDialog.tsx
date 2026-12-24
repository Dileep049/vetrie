import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type {
  CalendarAudienceScope,
  CalendarAudienceTargets,
  CalendarEvent,
  CalendarEventType,
  CalendarMutationPayload,
  CalendarOptionsResponse,
} from '../types/calendar'
import { CalendarAudienceSelector } from './calendar/CalendarAudienceSelector'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  Button,
  Input,
  Textarea,
  Switch,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'

const schema = z
  .object({
    title: z.string().min(2, 'Title must be at least 2 characters'),
    description: z.string().optional(),
    type: z.enum(['holiday', 'exam', 'meeting', 'event', 'sports', 'other']),
    startDate: z.string().min(1),
    endDate: z.string().min(1),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    allDay: z.boolean(),
    location: z.string().optional(),
    class: z.string().optional(),
    color: z.string().optional(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: 'End date cannot be earlier than start date',
    path: ['endDate'],
  })

const COLOR_PRESETS = ['#008C95', '#69F0EC', '#082B4C', '#F59E0B', '#EF4444', '#8B5CF6']

type FormData = z.infer<typeof schema>

interface CalendarEventFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  event?: CalendarEvent | null
  defaultDate?: string
  options?: CalendarOptionsResponse
  onSubmit: (data: CalendarMutationPayload) => void
  isLoading?: boolean
}

export function CalendarEventFormDialog({
  open,
  onOpenChange,
  event,
  defaultDate,
  options,
  onSubmit,
  isLoading,
}: CalendarEventFormDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      type: 'event',
      startDate: '',
      endDate: '',
      startTime: '09:00',
      endTime: '10:00',
      allDay: true,
      description: '',
      location: '',
      class: '',
      color: '#008C95',
    },
  })

  const [scopes, setScopes] = useState<CalendarAudienceScope[]>(['all_users'])
  const [targets, setTargets] = useState<CalendarAudienceTargets>({})
  const [audienceError, setAudienceError] = useState('')

  const type = watch('type')
  const allDay = watch('allDay')

  useEffect(() => {
    if (!open) return
    if (event) {
      reset({
        title: event.title,
        description: event.description ?? '',
        type: event.type,
        startDate: event.startDate,
        endDate: event.endDate,
        startTime: event.startTime ?? '09:00',
        endTime: event.endTime ?? '10:00',
        allDay: event.allDay,
        location: event.location ?? '',
        class: event.class ?? '',
        color: event.color ?? '#008C95',
      })
      setScopes(event.audienceScopes?.length ? event.audienceScopes : ['all_users'])
      setTargets(event.audienceTargets ?? {})
    } else {
      const date = defaultDate ?? new Date().toISOString().split('T')[0]
      reset({
        title: '',
        type: 'event',
        startDate: date,
        endDate: date,
        startTime: '09:00',
        endTime: '10:00',
        allDay: true,
        description: '',
        location: '',
        class: '',
        color: '#008C95',
      })
      setScopes(['all_users'])
      setTargets({})
    }
    setAudienceError('')
  }, [event, open, reset, defaultDate])

  const submitForm = (data: FormData) => {
    if (scopes.length === 0) {
      setAudienceError('Please select at least one audience under Visible To.')
      return
    }
    onSubmit({
      ...data,
      category: 'event',
      audienceScopes: scopes,
      audienceTargets: targets,
      startTime: data.allDay ? undefined : data.startTime,
      endTime: data.allDay ? undefined : data.endTime,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{event ? 'Edit Event' : 'New Event'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(submitForm)} className="space-y-4">
          <Input label="Title" error={errors.title?.message} {...register('title')} required />
          <div>
            <label className="block text-sm font-medium mb-1.5">Event Type</label>
            <Select value={type} onValueChange={(v) => setValue('type', v as CalendarEventType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="event">Event</SelectItem>
                <SelectItem value="exam">Exam</SelectItem>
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
          {!allDay && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Start Time" type="time" {...register('startTime')} />
              <Input label="End Time" type="time" {...register('endTime')} />
            </div>
          )}

          <CalendarAudienceSelector
            label="Visible To"
            required
            scopes={scopes}
            targets={targets}
            options={options}
            error={audienceError}
            onChange={(nextScopes, nextTargets) => {
              setScopes(nextScopes)
              setTargets(nextTargets)
              setAudienceError('')
            }}
          />

          <Input label="Location" {...register('location')} />
          <div>
            <label className="block text-sm font-medium mb-1.5">Event Color</label>
            <div className="flex items-center gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setValue('color', preset)}
                  className={`h-6 w-6 rounded-full border-2 transition-transform cursor-pointer ${
                    watch('color') === preset ? 'scale-110 border-[#082B4C]' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: preset }}
                  aria-label={`Select color ${preset}`}
                />
              ))}
              <Input type="color" className="w-12 h-8 p-1" {...register('color')} />
            </div>
          </div>
          <Textarea label="Description" {...register('description')} />
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isLoading}>
              {event ? 'Save Changes' : 'Create Event'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
