import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertTriangle, Building2, Check, Search, X } from 'lucide-react'
import type { TimetableSlot, DayOfWeek } from '../types/timetable'
import { ALL_DAYS_OF_WEEK, DEFAULT_WORKING_DAYS } from '../types/timetable'
import type { Room } from '@/features/setup/types'
import type { ApiError } from '@/lib/http'
import { cn } from '@/utils/cn'
import {
  Badge, Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  class: z.string().min(1),
  section: z.string().min(1),
  dayOfWeek: z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']),
  period: z.number().min(1).max(14),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  subject: z.string().min(1),
  teacherId: z.string().min(1),
  teacherName: z.string().min(1),
  roomId: z.string().optional(),
  room: z.string().optional(),
})

type FormData = z.infer<typeof schema>

export interface TimetableSlotSubmitData extends FormData {
  timetableVersionId?: string
  academicYearId?: string
  classId?: string
  sectionId?: string
  subjectId?: string
}

interface SubjectOption {
  subject: string
  teacherId: string
  teacherName: string
}

interface ClassCatalogItem {
  classId: string
  sectionId: string
  class: string
  section: string
}

interface SubjectCatalogItem {
  id: string
  code: string
  name: string
}

interface TimetableSlotFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  slot?: TimetableSlot | null
  defaultClass?: string
  defaultSection?: string
  defaultDay?: DayOfWeek
  defaultPeriod?: number
  defaultStartTime?: string
  defaultEndTime?: string
  defaultTeacherId?: string
  defaultRoomId?: string
  existingSlots?: TimetableSlot[]
  workingDays?: DayOfWeek[]
  timetableVersionId?: string
  academicYearId?: string
  teachers: { id: string; name: string }[]
  subjects?: SubjectOption[]
  subjectCatalog?: SubjectCatalogItem[]
  classCatalog?: ClassCatalogItem[]
  rooms?: Room[]
  classOptions?: string[]
  sectionOptions?: string[]
  serverError?: ApiError | null
  onClearServerError?: () => void
  onSubmit: (data: TimetableSlotSubmitData) => void
  isLoading?: boolean
}

function formatRoomLabel(r: Room): string {
  return r.name ? `${r.number} · ${r.name}` : r.number
}

export function TimetableSlotFormDialog({
  open,
  onOpenChange,
  slot,
  defaultClass,
  defaultSection,
  defaultDay,
  defaultPeriod,
  defaultStartTime,
  defaultEndTime,
  defaultTeacherId,
  defaultRoomId,
  existingSlots = [],
  workingDays = DEFAULT_WORKING_DAYS,
  timetableVersionId,
  academicYearId,
  teachers,
  subjects = [],
  subjectCatalog = [],
  classCatalog = [],
  rooms = [],
  classOptions = [],
  sectionOptions = [],
  serverError,
  onClearServerError,
  onSubmit,
  isLoading,
}: TimetableSlotFormDialogProps) {
  const [roomSearch, setRoomSearch] = useState('')
  const [roomPickerOpen, setRoomPickerOpen] = useState(false)
  const onClearServerErrorRef = useRef(onClearServerError)
  onClearServerErrorRef.current = onClearServerError

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      class: defaultClass ?? '10',
      section: defaultSection ?? 'A',
      dayOfWeek: 'monday',
      period: 1,
      startTime: '08:00',
      endTime: '08:45',
      subject: '',
      teacherId: '',
      teacherName: '',
      roomId: '',
      room: '',
    },
  })

  const dayOfWeek = watch('dayOfWeek')
  const periodValue = watch('period')
  const teacherId = watch('teacherId')
  const subject = watch('subject')
  const classValue = watch('class')
  const sectionValue = watch('section')
  const roomId = watch('roomId')
  const roomLabel = watch('room')

  const busyTeacherMap = useMemo(() => {
    const map = new Map<string, string>()
    const pNum = Number(periodValue)
    for (const s of existingSlots) {
      if (slot && s.id === slot.id) continue
      if (s.dayOfWeek === dayOfWeek && Number(s.period) === pNum && s.teacherId) {
        map.set(s.teacherId, `${s.class}-${s.section}`)
      }
    }
    return map
  }, [existingSlots, slot, dayOfWeek, periodValue])

  const busyRoomMap = useMemo(() => {
    const map = new Map<string, string>()
    const pNum = Number(periodValue)
    for (const s of existingSlots) {
      if (slot && s.id === slot.id) continue
      if (s.dayOfWeek === dayOfWeek && Number(s.period) === pNum && s.roomId) {
        map.set(s.roomId, `${s.class}-${s.section}`)
      }
    }
    return map
  }, [existingSlots, slot, dayOfWeek, periodValue])

  const mergedSubjectOptions = useMemo(() => {
    const names = new Set<string>()
    const list: string[] = []
    for (const s of subjects) {
      if (s.subject && !names.has(s.subject)) {
        names.add(s.subject)
        list.push(s.subject)
      }
    }
    for (const s of subjectCatalog) {
      if (s.name && !names.has(s.name)) {
        names.add(s.name)
        list.push(s.name)
      }
    }
    return list
  }, [subjects, subjectCatalog])

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase()
    if (!q) return rooms
    return rooms.filter((r) =>
      `${r.number} ${r.code ?? ''} ${r.name ?? ''} ${r.kind ?? ''}`.toLowerCase().includes(q),
    )
  }, [rooms, roomSearch])

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === roomId),
    [rooms, roomId],
  )

  useEffect(() => {
    if (!open) return
    setRoomSearch('')
    setRoomPickerOpen(false)
    onClearServerErrorRef.current?.()
    if (slot) {
      const matchedRoom = slot.roomId
        ? rooms.find((r) => r.id === slot.roomId)
        : rooms.find((r) => r.number === slot.room || formatRoomLabel(r) === slot.room)
      reset({
        class: slot.class,
        section: slot.section,
        dayOfWeek: slot.dayOfWeek,
        period: slot.period,
        startTime: slot.startTime,
        endTime: slot.endTime,
        subject: slot.subject,
        teacherId: slot.teacherId,
        teacherName: slot.teacherName,
        roomId: slot.roomId || matchedRoom?.id || '',
        room: slot.room ?? (matchedRoom ? formatRoomLabel(matchedRoom) : ''),
      })
    } else {
      const targetDay = defaultDay ?? workingDays[0] ?? 'monday'
      const targetPeriod = defaultPeriod ?? 1
      const occupiedTeachersAtCell = new Set(
        existingSlots
          .filter((s) => s.dayOfWeek === targetDay && Number(s.period) === Number(targetPeriod))
          .map((s) => s.teacherId),
      )
      const initialTeacher =
        (defaultTeacherId ? teachers.find((t) => t.id === defaultTeacherId) : undefined) ??
        teachers.find((t) => !occupiedTeachersAtCell.has(t.id)) ??
        teachers[0]
      const initialRoom = defaultRoomId ? rooms.find((r) => r.id === defaultRoomId) : undefined

      reset({
        class: defaultClass ?? classOptions[0] ?? '10',
        section: defaultSection ?? sectionOptions[0] ?? 'A',
        dayOfWeek: targetDay,
        period: targetPeriod,
        startTime: defaultStartTime ?? '08:00',
        endTime: defaultEndTime ?? '08:45',
        subject: '',
        teacherId: initialTeacher?.id ?? '',
        teacherName: initialTeacher?.name ?? '',
        roomId: initialRoom?.id ?? '',
        room: initialRoom ? formatRoomLabel(initialRoom) : '',
      })
    }
    // Intentionally initialize form only when dialog opens or target slot/prefill changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    slot?.id,
    defaultClass,
    defaultSection,
    defaultDay,
    defaultPeriod,
    defaultStartTime,
    defaultEndTime,
    defaultTeacherId,
    defaultRoomId,
  ])

  useEffect(() => {
    const teacher = teachers.find((t) => t.id === teacherId)
    if (teacher) setValue('teacherName', teacher.name)
  }, [teacherId, teachers, setValue])

  useEffect(() => {
    const alloc = subjects.find((s) => s.subject === subject)
    if (alloc) {
      setValue('teacherId', alloc.teacherId)
      setValue('teacherName', alloc.teacherName)
    }
  }, [subject, subjects, setValue])

  const conflictField = serverError?.field
  const hasFieldConflict = (fieldName: string) => conflictField === fieldName

  const handleFormSubmit = (data: FormData) => {
    const catalogEntry = classCatalog.find(
      (c) => c.class === data.class && c.section === data.section,
    )
    const subjectEntry = subjectCatalog.find(
      (s) =>
        s.name.trim().toLowerCase() === data.subject.trim().toLowerCase() ||
        s.code.trim().toLowerCase() === data.subject.trim().toLowerCase(),
    )

    onSubmit({
      ...data,
      timetableVersionId: timetableVersionId || slot?.timetableVersionId,
      academicYearId: academicYearId || slot?.academicYearId,
      classId: catalogEntry?.classId || slot?.classId,
      sectionId: catalogEntry?.sectionId || slot?.sectionId,
      subjectId: subjectEntry?.id || slot?.subjectId,
      roomId: data.roomId || undefined,
      room: data.room || undefined,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{slot ? 'Edit Timetable Slot' : 'Add Timetable Slot'}</DialogTitle>
        </DialogHeader>

        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 p-3 text-sm text-[var(--color-danger)]"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">Schedule Conflict</span>
                  {serverError.code && (
                    <Badge variant="danger" className="text-[10px]">
                      {serverError.code}
                    </Badge>
                  )}
                  {serverError.field && (
                    <span className="text-xs opacity-80">Field: {serverError.field}</span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[var(--color-foreground)]">
                  {serverError.message}
                </p>
                {serverError.conflictingSlotId && (
                  <p className="text-[11px] opacity-80">
                    Conflicting slot ID: <code>{serverError.conflictingSlotId}</code>
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {classOptions.length > 0 ? (
              <div>
                <label className="block text-sm font-medium mb-1.5">Class</label>
                <Select
                  value={classValue ?? ''}
                  onValueChange={(v) => {
                    onClearServerError?.()
                    setValue('class', v)
                  }}
                >
                  <SelectTrigger
                    className={cn(hasFieldConflict('class') && 'border-[var(--color-danger)] ring-1 ring-[var(--color-danger)]')}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {classOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <Input label="Class" error={errors.class?.message} {...register('class')} required />
            )}
            {sectionOptions.length > 0 ? (
              <div>
                <label className="block text-sm font-medium mb-1.5">Section</label>
                <Select
                  value={sectionValue ?? ''}
                  onValueChange={(v) => {
                    onClearServerError?.()
                    setValue('section', v)
                  }}
                >
                  <SelectTrigger
                    className={cn(hasFieldConflict('section') && 'border-[var(--color-danger)] ring-1 ring-[var(--color-danger)]')}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {sectionOptions.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <Input label="Section" error={errors.section?.message} {...register('section')} required />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Day</label>
              <Select
                value={dayOfWeek ?? 'monday'}
                onValueChange={(v) => {
                  onClearServerError?.()
                  setValue('dayOfWeek', v as DayOfWeek)
                }}
              >
                <SelectTrigger
                  className={cn(hasFieldConflict('dayOfWeek') && 'border-[var(--color-danger)] ring-1 ring-[var(--color-danger)]')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(workingDays.length ? workingDays : ALL_DAYS_OF_WEEK).map((d) => (
                    <SelectItem key={d} value={d} className="capitalize">{d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {hasFieldConflict('dayOfWeek') && (
                <p className="mt-1 text-xs text-[var(--color-danger)]">{serverError?.message}</p>
              )}
            </div>
            <Input
              label="Period"
              type="number"
              error={errors.period?.message || (hasFieldConflict('period') ? serverError?.message : undefined)}
              {...register('period', {
                valueAsNumber: true,
                onChange: () => onClearServerError?.(),
              })}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Start time" type="time" {...register('startTime')} required />
            <Input label="End time" type="time" {...register('endTime')} required />
          </div>

          {mergedSubjectOptions.length > 0 ? (
            <div>
              <label className="block text-sm font-medium mb-1.5">Subject</label>
              <Select
                value={subject ?? ''}
                onValueChange={(v) => {
                  onClearServerError?.()
                  setValue('subject', v)
                }}
              >
                <SelectTrigger
                  className={cn(hasFieldConflict('subject') && 'border-[var(--color-danger)] ring-1 ring-[var(--color-danger)]')}
                >
                  <SelectValue placeholder="Select subject" />
                </SelectTrigger>
                <SelectContent>
                  {mergedSubjectOptions.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <Input label="Subject" error={errors.subject?.message} {...register('subject')} required />
          )}

          <div>
            <Select
              value={teacherId ?? ''}
              onValueChange={(v) => {
                onClearServerError?.()
                setValue('teacherId', v)
              }}
            >
              <SelectTrigger
                label="Teacher"
                className={cn(hasFieldConflict('teacherId') && 'border-[var(--color-danger)] ring-1 ring-[var(--color-danger)]')}
              >
                <SelectValue placeholder="Select teacher" />
              </SelectTrigger>
              <SelectContent>
                {teachers.map((t) => {
                  const busySection = busyTeacherMap.get(t.id)
                  return (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}{busySection ? ` (Busy: ${busySection})` : ''}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
            {hasFieldConflict('teacherId') && (
              <p className="mt-1 text-xs text-[var(--color-danger)]">{serverError?.message}</p>
            )}
          </div>

          {/* Searchable Room Selector */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[var(--color-foreground)]">
              Room
            </label>
            {rooms.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRoomPickerOpen((prev) => !prev)}
                    className={cn(
                      'flex h-10 w-full items-center justify-between rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] px-3 py-2 text-left text-sm transition-colors hover:border-[var(--color-primary)]',
                      hasFieldConflict('roomId') && 'border-[var(--color-danger)] ring-1 ring-[var(--color-danger)]',
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Building2 className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                      {selectedRoom ? (
                        <span className="truncate">
                          {formatRoomLabel(selectedRoom)}
                          {selectedRoom.capacity ? ` (Cap: ${selectedRoom.capacity})` : ''}
                        </span>
                      ) : roomLabel ? (
                        <span className="truncate">{roomLabel}</span>
                      ) : (
                        <span className="text-[var(--color-muted-foreground)]">Select a room (optional)</span>
                      )}
                    </span>
                    <span className="text-xs text-[var(--color-muted)] ml-2 shrink-0">
                      {roomPickerOpen ? 'Hide' : 'Browse'}
                    </span>
                  </button>
                  {(roomId || roomLabel) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Clear room"
                      onClick={() => {
                        onClearServerError?.()
                        setValue('roomId', '')
                        setValue('room', '')
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                {roomPickerOpen && (
                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-2 shadow-sm space-y-2">
                    <Input
                      placeholder="Search rooms by number, name, or type..."
                      leftIcon={<Search className="h-3.5 w-3.5" />}
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                    />
                    <div className="max-h-44 overflow-y-auto space-y-1">
                      {filteredRooms.length === 0 ? (
                        <p className="py-3 text-center text-xs text-[var(--color-muted)]">
                          No rooms match &ldquo;{roomSearch}&rdquo;
                        </p>
                      ) : (
                        filteredRooms.map((rm) => {
                          const active = rm.id === roomId
                          return (
                            <button
                              key={rm.id}
                              type="button"
                              onClick={() => {
                                onClearServerError?.()
                                setValue('roomId', rm.id)
                                setValue('room', formatRoomLabel(rm))
                                setRoomPickerOpen(false)
                              }}
                              className={cn(
                                'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors',
                                active
                                  ? 'bg-[var(--color-primary)]/15 text-[var(--color-foreground)] font-medium'
                                  : 'hover:bg-[var(--color-muted)]/15',
                              )}
                            >
                              <div className="min-w-0">
                                <p className="truncate font-medium">
                                  {formatRoomLabel(rm)}
                                  {busyRoomMap.has(rm.id) ? ` (Booked: ${busyRoomMap.get(rm.id)})` : ''}
                                </p>
                                <p className="text-[11px] text-[var(--color-muted)] capitalize">
                                  {rm.kind}{rm.code ? ` · ${rm.code}` : ''}{rm.isSpecial ? ' · Special' : ''}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 ml-2">
                                {typeof rm.capacity === 'number' && rm.capacity > 0 && (
                                  <Badge variant="outline" className="text-[10px]">
                                    Cap {rm.capacity}
                                  </Badge>
                                )}
                                {active && <Check className="h-3.5 w-3.5 text-[var(--color-primary)]" />}
                              </div>
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>
                )}

                {hasFieldConflict('roomId') && (
                  <p className="text-xs text-[var(--color-danger)]">{serverError?.message}</p>
                )}
              </div>
            ) : (
              <Input
                placeholder="No campus rooms configured yet — enter room label"
                error={hasFieldConflict('roomId') ? serverError?.message : undefined}
                {...register('room', { onChange: () => onClearServerError?.() })}
              />
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {slot ? 'Update' : 'Create'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
