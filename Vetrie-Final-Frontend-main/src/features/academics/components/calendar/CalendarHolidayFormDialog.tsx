import { useEffect, useRef, useState } from 'react'
import { CalendarOff } from 'lucide-react'
import type {
  CalendarAudienceScope,
  CalendarAudienceTargets,
  CalendarEvent,
  CalendarMutationPayload,
  CalendarOptionsResponse,
  HolidayCategory,
} from '../../types/calendar'
import { CalendarAudienceSelector } from './CalendarAudienceSelector'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@/components/ui'

const HOLIDAY_CATEGORIES: Array<{ value: HolidayCategory; label: string }> = [
  { value: 'public', label: 'Public Holiday' },
  { value: 'school', label: 'School Holiday' },
  { value: 'festival', label: 'Festival Holiday' },
  { value: 'vacation', label: 'Vacation' },
  { value: 'special', label: 'Special Holiday' },
  { value: 'campus', label: 'Campus-specific Holiday' },
]

export function CalendarHolidayFormDialog({
  open,
  onOpenChange,
  event,
  defaultDate,
  options,
  isLoading,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  event?: CalendarEvent | null
  defaultDate?: string
  options?: CalendarOptionsResponse
  isLoading?: boolean
  onSubmit: (data: CalendarMutationPayload) => void
}) {
  const [title, setTitle] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [holidayCategory, setHolidayCategory] = useState<HolidayCategory>('school')
  const [campus, setCampus] = useState('')
  const [description, setDescription] = useState('')
  const [allDay, setAllDay] = useState(true)
  const [excludeFromWorkingDays, setExcludeFromWorkingDays] = useState(true)
  const [scopes, setScopes] = useState<CalendarAudienceScope[]>(['all_users'])
  const [targets, setTargets] = useState<CalendarAudienceTargets>({})
  const [error, setError] = useState('')

  const eventRef = useRef(event)
  eventRef.current = event

  useEffect(() => {
    if (!open) return
    const existing = eventRef.current
    const fallbackDate = defaultDate || new Date().toISOString().slice(0, 10)
    if (existing) {
      setTitle(existing.title || '')
      setStartDate(String(existing.startDate || fallbackDate).slice(0, 10))
      setEndDate(String(existing.endDate || existing.startDate || fallbackDate).slice(0, 10))
      setHolidayCategory(existing.holidayCategory || 'school')
      setCampus(existing.campus || '')
      setDescription(existing.description || '')
      setAllDay(existing.allDay !== false)
      setExcludeFromWorkingDays(existing.excludeFromWorkingDays !== false)
      setScopes(existing.audienceScopes?.length ? existing.audienceScopes : ['all_users'])
      setTargets(existing.audienceTargets ?? {})
    } else {
      setTitle('')
      setStartDate(fallbackDate)
      setEndDate(fallbackDate)
      setHolidayCategory('school')
      setCampus('')
      setDescription('')
      setAllDay(true)
      setExcludeFromWorkingDays(true)
      setScopes(['all_users'])
      setTargets({})
    }
    setError('')
  }, [open, defaultDate])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return setError('Holiday name is required.')
    if (!startDate || !endDate) return setError('Start and end dates are required.')
    if (endDate < startDate) return setError('End date cannot be earlier than start date.')
    if (scopes.length === 0) return setError('Select at least one applicable audience.')

    setError('')
    onSubmit({
      title: title.trim(),
      type: 'holiday',
      category: 'holiday',
      startDate,
      endDate,
      allDay,
      color: '#EA580C',
      holidayCategory,
      campus: holidayCategory === 'campus' ? campus.trim() || undefined : undefined,
      description: description.trim() || undefined,
      excludeFromWorkingDays,
      audienceScopes: scopes,
      audienceTargets: targets,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#082B4C]">
            <CalendarOff className="h-5 w-5 text-orange-600" />
            {event ? 'Edit Holiday' : 'New Holiday'}
          </DialogTitle>
          <DialogDescription>
            Holidays synchronize with the Academic Calendar and optionally exclude dates from Attendance working days.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Holiday Name"
            placeholder="e.g. Republic Day / Winter Break"
            value={title}
            onChange={(e) => { setTitle(e.target.value); setError('') }}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
            <Input
              label="End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Holiday Category</label>
              <Select
                value={holidayCategory}
                onValueChange={(v) => setHolidayCategory(v as HolidayCategory)}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {HOLIDAY_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {holidayCategory === 'campus' && (
              <Input
                label="Campus"
                placeholder="e.g. Main Campus"
                value={campus}
                onChange={(e) => setCampus(e.target.value)}
              />
            )}
          </div>

          <CalendarAudienceSelector
            label="Applicable Audience"
            scopes={scopes}
            targets={targets}
            options={options}
            onChange={(s, t) => { setScopes(s); setTargets(t); setError('') }}
          />

          <div className="rounded-xl border border-[var(--color-border)] p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">All Day</span>
              <Switch checked={allDay} onCheckedChange={setAllDay} />
            </div>
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--color-border)]">
              <div>
                <p className="text-sm font-medium">Exclude from Attendance Working Days</p>
                <p className="text-xs text-[var(--color-muted)]">
                  Syncs with Academic Year calendar and prevents duplicate working-day exclusions.
                </p>
              </div>
              <Switch
                checked={excludeFromWorkingDays}
                onCheckedChange={setExcludeFromWorkingDays}
              />
            </div>
          </div>

          <Textarea
            label="Description"
            placeholder="Optional holiday details..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
          />

          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isLoading}>
              {event ? 'Save Holiday' : 'Create Holiday'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
