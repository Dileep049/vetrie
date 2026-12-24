import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Link2,
  Search,
  Users,
  Video,
  X,
} from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { APP_NAME } from '@/constants/app'
import { academicsService } from '../../services/academicsService'
import type {
  CalendarConflictCheckResponse,
  CalendarEvent,
  CalendarMutationPayload,
  CalendarOptionsResponse,
  CalendarParticipant,
  MeetingMode,
} from '../../types/calendar'
import {
  Badge,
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

const MEETING_TYPES = [
  { value: 'department', label: 'Department Meeting' },
  { value: 'academic_staff', label: 'Academic Staff Meeting' },
  { value: 'coordinator', label: 'Coordinator Meeting' },
  { value: 'administrative', label: 'Administrative Meeting' },
  { value: 'principal', label: 'Principal Meeting' },
  { value: 'individual', label: 'Individual Meeting' },
  { value: 'internal_discussion', label: 'Internal Discussion' },
  { value: 'other', label: 'Other' },
] as const

const REMINDER_OPTIONS = [
  { value: 'none', label: 'No reminder' },
  { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' },
  { value: '60', label: '1 hour before' },
  { value: '1440', label: '1 day before' },
]

export function CalendarMeetingFormDialog({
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
  const { user } = useAuth()
  const organizerDisplay = user ? `${user.firstName} ${user.lastName}`.trim() || user.email : 'Current User'

  const [title, setTitle] = useState('')
  const [meetingType, setMeetingType] = useState('department')
  const [department, setDepartment] = useState('none')
  const [meetingDate, setMeetingDate] = useState('')
  const [startTime, setStartTime] = useState('10:00')
  const [endTime, setEndTime] = useState('11:00')
  const [meetingMode, setMeetingMode] = useState<MeetingMode>('in_person')
  const [location, setLocation] = useState('')
  const [meetingLink, setMeetingLink] = useState('')
  const [agenda, setAgenda] = useState('')
  const [description, setDescription] = useState('')
  const [blockCalendar, setBlockCalendar] = useState(true)
  const [isMandatoryBlocking, setIsMandatoryBlocking] = useState(false)
  const [reminder, setReminder] = useState('30')
  const [participants, setParticipants] = useState<CalendarParticipant[]>([])
  const [partSearch, setPartSearch] = useState('')
  const [conflictData, setConflictData] = useState<CalendarConflictCheckResponse | null>(null)
  const [checkingConflicts, setCheckingConflicts] = useState(false)
  const [error, setError] = useState('')

  const eventRef = useRef(event)
  eventRef.current = event
  const canBlock = options?.permissions?.canBlockCalendars ?? true

  useEffect(() => {
    if (!open) return
    const existing = eventRef.current
    if (existing) {
      setTitle(existing.title || '')
      setMeetingType(String(existing.meetingType || 'department'))
      setDepartment(existing.department || 'none')
      setMeetingDate(String(existing.startDate || defaultDate || new Date().toISOString().slice(0, 10)).slice(0, 10))
      setStartTime(existing.startTime || '10:00')
      setEndTime(existing.endTime || '11:00')
      setMeetingMode(existing.meetingMode || 'in_person')
      setLocation(existing.location || '')
      setMeetingLink(existing.meetingLink || '')
      setAgenda(existing.agenda || '')
      setDescription(existing.description || '')
      setBlockCalendar(existing.blockCalendar !== false)
      setIsMandatoryBlocking(Boolean(existing.isMandatoryBlocking))
      setReminder(existing.reminderMinutes != null ? String(existing.reminderMinutes) : 'none')
      setParticipants(existing.participants ?? [])
    } else {
      setTitle('')
      setMeetingType('department')
      setDepartment('none')
      setMeetingDate(defaultDate || new Date().toISOString().slice(0, 10))
      setStartTime('10:00')
      setEndTime('11:00')
      setMeetingMode('in_person')
      setLocation('')
      setMeetingLink('')
      setAgenda('')
      setDescription('')
      setBlockCalendar(canBlock)
      setIsMandatoryBlocking(false)
      setReminder('30')
      setParticipants([])
    }
    setConflictData(null)
    setPartSearch('')
    setError('')
  }, [open, defaultDate, canBlock])

  // Combined searchable pool of staff & individual users
  const selectablePeople = useMemo(() => {
    const map = new Map<string, CalendarParticipant>()
    for (const s of options?.staff ?? []) {
      const key = s.userId || s.id
      map.set(key, {
        participantKey: key,
        userId: s.userId,
        staffId: s.id,
        name: s.name,
        email: s.email,
        role: s.designation,
        department: s.department,
        responseStatus: 'pending',
        slotBlocked: blockCalendar,
      })
    }
    for (const u of options?.users ?? []) {
      if (!map.has(u.id)) {
        map.set(u.id, {
          participantKey: u.id,
          userId: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          department: u.department,
          responseStatus: 'pending',
          slotBlocked: blockCalendar,
        })
      }
    }
    return Array.from(map.values())
  }, [options?.staff, options?.users, blockCalendar])

  const filteredPeople = useMemo(() => {
    const q = partSearch.trim().toLowerCase()
    if (!q) return selectablePeople
    return selectablePeople.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.department && p.department.toLowerCase().includes(q)) ||
        (p.email && p.email.toLowerCase().includes(q)) ||
        (p.role && p.role.toLowerCase().includes(q)),
    )
  }, [selectablePeople, partSearch])

  const toggleParticipant = (person: CalendarParticipant) => {
    setParticipants((prev) =>
      prev.some((x) => x.participantKey === person.participantKey)
        ? prev.filter((x) => x.participantKey !== person.participantKey)
        : [...prev, { ...person, slotBlocked: blockCalendar }],
    )
  }

  const handleAddDepartmentMembers = () => {
    if (!department || department === 'none') return
    const deptMatches = selectablePeople.filter(
      (p) => p.department && p.department.toLowerCase() === department.toLowerCase(),
    )
    setParticipants((prev) => {
      const next = [...prev]
      for (const m of deptMatches) {
        if (!next.some((x) => x.participantKey === m.participantKey)) {
          next.push({ ...m, slotBlocked: blockCalendar })
        }
      }
      return next
    })
  }

  const runConflictCheck = async () => {
    if (!meetingDate || !startTime || !endTime || participants.length === 0) return
    setCheckingConflicts(true)
    try {
      const keys = participants.map((p) => p.userId || p.participantKey)
      const res = await academicsService.checkCalendarConflicts({
        date: meetingDate,
        startTime,
        endTime,
        participantKeys: keys,
        excludeEventId: event?.id,
      })
      setConflictData(res)
    } catch {
      // ignore manual check error
    } finally {
      setCheckingConflicts(false)
    }
  }

  // Re-run conflict check automatically when date/time/participants change while open
  useEffect(() => {
    if (!open || !meetingDate || !startTime || !endTime || participants.length === 0 || endTime <= startTime) {
      setConflictData(null)
      return
    }
    const timer = setTimeout(() => {
      const keys = participants.map((p) => p.userId || p.participantKey)
      academicsService
        .checkCalendarConflicts({
          date: meetingDate,
          startTime,
          endTime,
          participantKeys: keys,
          excludeEventId: eventRef.current?.id,
        })
        .then(setConflictData)
        .catch(() => setConflictData(null))
    }, 250)
    return () => clearTimeout(timer)
  }, [open, meetingDate, startTime, endTime, participants])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return setError('Meeting title is required.')
    if (!meetingDate) return setError('Meeting date is required.')
    if (!startTime || !endTime || endTime <= startTime) {
      return setError('End time must be after start time.')
    }
    if (participants.length === 0) {
      return setError('Select at least one participant.')
    }
    if ((meetingMode === 'online' || meetingMode === 'hybrid') && meetingLink.trim()) {
      try {
        const u = new URL(meetingLink.trim())
        if (!['http:', 'https:'].includes(u.protocol)) throw new Error('bad')
      } catch {
        return setError('Please enter a valid Google Meet or meeting URL (e.g. https://meet.google.com/abc-defg-hij).')
      }
    }

    setError('')
    onSubmit({
      title: title.trim(),
      type: 'meeting',
      category: 'meeting',
      startDate: meetingDate,
      endDate: meetingDate,
      startTime,
      endTime,
      allDay: false,
      color: '#1D4ED8',
      organizerName: event?.organizerName || organizerDisplay,
      meetingType,
      meetingMode,
      meetingLink: meetingMode === 'in_person' ? undefined : meetingLink.trim() || undefined,
      location: meetingMode === 'online' ? undefined : location.trim() || undefined,
      agenda: agenda.trim() || undefined,
      description: description.trim() || undefined,
      department: department !== 'none' ? department : undefined,
      blockCalendar: canBlock ? blockCalendar : false,
      isMandatoryBlocking: options?.permissions?.canMandatoryBlock ? isMandatoryBlocking : false,
      reminderMinutes: reminder !== 'none' ? Number(reminder) : undefined,
      participants: participants.map((p) => ({
        ...p,
        slotBlocked: (canBlock && blockCalendar) && p.responseStatus !== 'declined',
      })),
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#082B4C]">
            <Users className="h-5 w-5 text-blue-600" />
            {event ? 'Edit Internal Meeting' : 'New Internal Meeting'}
          </DialogTitle>
          <DialogDescription>
            Schedule meetings, verify participant availability, block internal calendars, and share Google Meet links.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Meeting Title"
              placeholder="e.g. Science Department Curriculum Sync"
              value={title}
              onChange={(e) => { setTitle(e.target.value); setError('') }}
              required
            />
            <div>
              <label className="block text-sm font-medium mb-1.5">Meeting Type</label>
              <Select value={meetingType} onValueChange={setMeetingType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MEETING_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Organizer"
              value={event?.organizerName || organizerDisplay}
              disabled
            />
            <div>
              <label className="block text-sm font-medium mb-1.5">Department</label>
              <div className="flex gap-2">
                <Select value={department} onValueChange={setDepartment}>
                  <SelectTrigger><SelectValue placeholder="Optional department" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">All / Cross-Department</SelectItem>
                    {(options?.departments ?? []).map((d) => (
                      <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {department !== 'none' && (
                  <Button type="button" size="sm" variant="outline" onClick={handleAddDepartmentMembers}>
                    + Dept Staff
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Meeting Date"
              type="date"
              value={meetingDate}
              onChange={(e) => setMeetingDate(e.target.value)}
              required
            />
            <Input
              label="Start Time"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
            <Input
              label="End Time"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </div>

          {/* Participants Multi-Select */}
          <div className="space-y-2 rounded-xl border border-[var(--color-border)] p-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-medium">
                Participants <span className="text-rose-500">*</span> ({participants.length})
              </label>
              {participants.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={runConflictCheck}
                  isLoading={checkingConflicts}
                >
                  <Clock className="h-3.5 w-3.5 mr-1" /> Check Availability
                </Button>
              )}
            </div>

            {participants.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {participants.map((p) => {
                  const statusItem = conflictData?.participantStatuses.find(
                    (s) => s.participantKey === (p.userId || p.participantKey),
                  )
                  const isBusy = statusItem && !statusItem.available
                  return (
                    <Badge
                      key={p.participantKey}
                      variant="outline"
                      className={`gap-1 pr-1 ${
                        isBusy
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : 'border-blue-200 bg-blue-50 text-blue-800'
                      }`}
                    >
                      <span>{p.name}</span>
                      {statusItem && (
                        <span className="text-[10px] font-bold">
                          {isBusy ? '· Busy' : '· Free'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleParticipant(p)}
                        className="rounded-full p-0.5 hover:bg-black/10 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  )
                })}
              </div>
            )}

            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-[var(--color-muted)]" />
              <Input
                placeholder="Search staff or users to invite..."
                value={partSearch}
                onChange={(e) => setPartSearch(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
              {filteredPeople.map((person) => {
                const selected = participants.some((x) => x.participantKey === person.participantKey)
                return (
                  <button
                    key={person.participantKey}
                    type="button"
                    onClick={() => toggleParticipant(person)}
                    className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                      selected
                        ? 'bg-blue-50 text-blue-800 font-semibold'
                        : 'hover:bg-[var(--color-surface)]'
                    }`}
                  >
                    <span className="truncate">
                      {person.name}
                      {(person.department || person.role) && (
                        <span className="text-[11px] text-[var(--color-muted)] font-normal ml-1.5">
                          · {[person.role, person.department].filter(Boolean).join(' / ')}
                        </span>
                      )}
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />}
                  </button>
                )
              })}
            </div>

            {/* Conflict Warning & Alternative Time Selection */}
            {conflictData && conflictData.hasConflicts && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  Overlapping Meeting Warning ({conflictData.busyCount} participant busy)
                </p>
                {conflictData.participantStatuses
                  .filter((p) => !p.available)
                  .map((p) => {
                    const name =
                      participants.find((x) => (x.userId || x.participantKey) === p.participantKey)?.name ||
                      p.participantKey
                    return (
                      <p key={p.participantKey}>
                        <strong>{name}:</strong>{' '}
                        {p.conflicts.map((c) => `${c.title} (${c.startTime}–${c.endTime})`).join(', ')}
                      </p>
                    )
                  })}
                {conflictData.suggestedSlots.length > 0 && (
                  <div className="pt-1 space-y-1">
                    <p className="font-medium">Suggested Available Times:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {conflictData.suggestedSlots.map((slot) => (
                        <button
                          key={`${slot.startTime}-${slot.endTime}`}
                          type="button"
                          onClick={() => {
                            setStartTime(slot.startTime)
                            setEndTime(slot.endTime)
                          }}
                          className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-xs font-medium hover:bg-amber-100 cursor-pointer"
                        >
                          {slot.startTime} – {slot.endTime}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {conflictData && !conflictData.hasConflicts && participants.length > 0 && (
              <p className="text-xs text-emerald-700 flex items-center gap-1 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" /> All {participants.length} selected participants are available.
              </p>
            )}
          </div>

          {/* Mode, Location, Google Meet URL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Meeting Mode</label>
              <Select value={meetingMode} onValueChange={(v) => setMeetingMode(v as MeetingMode)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="in_person">In-person</SelectItem>
                  <SelectItem value="online">Online</SelectItem>
                  <SelectItem value="hybrid">Hybrid</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Reminder</label>
              <Select value={reminder} onValueChange={setReminder}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {REMINDER_OPTIONS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {meetingMode !== 'online' && (
            <Input
              label="Meeting Location"
              placeholder="e.g. Conference Room A / Principal Office"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          )}

          {(meetingMode === 'online' || meetingMode === 'hybrid') && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
                <Video className="h-4 w-4 text-blue-600" /> Google Meet / Online Meeting Link
              </div>
              <div className="relative">
                <Link2 className="h-4 w-4 absolute left-3 top-2.5 text-[var(--color-muted)]" />
                <Input
                  placeholder="https://meet.google.com/xxx-xxxx-xxx"
                  value={meetingLink}
                  onChange={(e) => { setMeetingLink(e.target.value); setError('') }}
                  className="pl-9 bg-white"
                />
              </div>
              <p className="text-[11px] text-[var(--color-muted)]">
                Paste an existing Google Meet URL. Authorized participants will see a Join Meeting button.
              </p>
            </div>
          )}

          <Input
            label="Agenda"
            placeholder="Key discussion points..."
            value={agenda}
            onChange={(e) => setAgenda(e.target.value)}
          />
          <Textarea
            label="Description"
            placeholder="Additional context or preparation notes..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
          />

          {/* Calendar Blocking Toggle */}
          <div className="rounded-xl border border-[var(--color-border)] p-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Block Participants&apos; Calendar</p>
                <p className="text-xs text-[var(--color-muted)]">
                  Reserves this slot on participants&apos; {APP_NAME} calendars as Busy until declined.
                </p>
              </div>
              <Switch
                checked={blockCalendar}
                disabled={!canBlock}
                onCheckedChange={setBlockCalendar}
              />
            </div>

            {options?.permissions?.canMandatoryBlock && blockCalendar && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--color-border)]">
                <div>
                  <p className="text-xs font-medium">Mandatory Blocking</p>
                  <p className="text-[11px] text-[var(--color-muted)]">
                    Keeps slot reserved even if participant declines (leadership only).
                  </p>
                </div>
                <Switch checked={isMandatoryBlocking} onCheckedChange={setIsMandatoryBlocking} />
              </div>
            )}
          </div>

          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isLoading}>
              {event ? 'Save Meeting' : 'Schedule Meeting'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
