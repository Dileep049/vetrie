import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { MapPin } from 'lucide-react'
import type { Admission } from '@/features/school/types/admission'
import type { CampusTour, CampusTourType } from '@/features/school/types/campusTour'
import { schoolService } from '@/features/school/services/schoolService'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@/components/ui'

interface AssignCampusVisitDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Single or multiple interested applicants */
  admissions: Admission[]
  onDone?: () => void
}

export function AssignCampusVisitDialog({
  open,
  onOpenChange,
  admissions,
  onDone,
}: AssignCampusVisitDialogProps) {
  const scope = useTenantScope()
  const [mode, setMode] = useState<'existing' | 'new'>('new')
  const [tours, setTours] = useState<CampusTour[]>([])
  const [loadingTours, setLoadingTours] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selectedTourId, setSelectedTourId] = useState('')

  const [title, setTitle] = useState('')
  const [type, setType] = useState<CampusTourType>('group')
  const [visitDate, setVisitDate] = useState('')
  const [visitTime, setVisitTime] = useState('10:00')
  const [capacity, setCapacity] = useState('20')
  const [meetingPoint, setMeetingPoint] = useState('')
  const [guideName, setGuideName] = useState('')
  const [notes, setNotes] = useState('')

  const count = admissions.length
  const multi = count > 1
  const headerLabel = multi
    ? `${count} interested applicants`
    : admissions[0]
      ? `${admissions[0].applicantFirstName} ${admissions[0].applicantLastName}`
      : ''

  const openTours = useMemo(
    () =>
      tours.filter(
        (t) =>
          t.status === 'scheduled'
          && t.participants.length + count <= t.capacity
          && (multi ? t.type === 'group' || t.capacity > 1 : true),
      ),
    [tours, count, multi],
  )

  const admissionKey = admissions.map((a) => a.id).sort().join(',')
  const { tenantId, schoolId } = scope
  const firstApplicantRef = useRef('')
  firstApplicantRef.current = admissions[0]?.applicantFirstName ?? ''

  useEffect(() => {
    if (!open || count === 0) return
    setMode('new')
    setSelectedTourId('')
    setType(multi ? 'group' : 'individual')
    setTitle(
      multi
        ? `Group campus tour (${count})`
        : `Campus visit — ${firstApplicantRef.current}`,
    )
    setVisitDate('')
    setVisitTime('10:00')
    setCapacity(multi ? String(Math.max(20, count)) : '1')
    setMeetingPoint('')
    setGuideName('')
    setNotes('')
    setLoadingTours(true)
    schoolService
      .getCampusTours({ tenantId, schoolId, limit: 50, status: 'scheduled', sortBy: 'visitDate', sortOrder: 'asc' })
      .then((res) => setTours(res.data))
      .catch((err: Error) => toast.error(err.message))
      .finally(() => setLoadingTours(false))
  }, [open, admissionKey, multi, count, tenantId, schoolId])

  const submit = async () => {
    if (admissions.length === 0) return
    setSaving(true)
    try {
      // Individual + multiple people → one private tour each
      if (mode === 'new' && type === 'individual' && multi) {
        if (!visitDate) {
          toast.error('Visit date is required')
          setSaving(false)
          return
        }
        for (const adm of admissions) {
          const tour = await schoolService.createCampusTour({
            ...scope,
            title: `Campus visit — ${adm.applicantFirstName} ${adm.applicantLastName}`.trim(),
            type: 'individual',
            visitDate: new Date(visitDate).toISOString(),
            visitTime,
            capacity: 1,
            meetingPoint: meetingPoint.trim() || undefined,
            guideName: guideName.trim() || undefined,
            notes: notes.trim() || undefined,
          })
          await schoolService.addCampusTourApplicant(tour.id, adm.id)
        }
        toast.success(`${count} individual campus visits created`)
        onOpenChange(false)
        onDone?.()
        return
      }

      let tourId = selectedTourId
      if (mode === 'new') {
        if (!visitDate) {
          toast.error('Visit date is required')
          setSaving(false)
          return
        }
        const tourType: CampusTourType = multi ? 'group' : type
        const tour = await schoolService.createCampusTour({
          ...scope,
          title:
            title.trim()
            || (tourType === 'group' ? `Group campus tour (${count})` : `Visit — ${headerLabel}`),
          type: tourType,
          visitDate: new Date(visitDate).toISOString(),
          visitTime,
          capacity: tourType === 'individual' ? 1 : Math.max(Number(capacity) || 20, count),
          meetingPoint: meetingPoint.trim() || undefined,
          guideName: guideName.trim() || undefined,
          notes: notes.trim() || undefined,
        })
        tourId = tour.id
      }

      if (!tourId) {
        toast.error('Select a tour or create a new one')
        setSaving(false)
        return
      }

      if (admissions.length === 1) {
        await schoolService.addCampusTourApplicant(tourId, admissions[0].id)
        toast.success(`${headerLabel} added to campus visit`)
      } else {
        await schoolService.addCampusTourApplicants(
          tourId,
          admissions.map((a) => a.id),
        )
        toast.success(`${count} applicants added to campus visit`)
      }
      onOpenChange(false)
      onDone?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign campus visit')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="size-5 text-[var(--color-primary)]" />
            Campus Visit — {headerLabel}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {multi && (
            <div className="rounded-lg border border-[var(--color-border)] bg-slate-50 p-3 max-h-36 overflow-y-auto">
              <p className="text-xs font-medium text-[var(--color-muted)] mb-2">Selected applicants</p>
              <ul className="space-y-1 text-sm">
                {admissions.map((a) => (
                  <li key={a.id}>
                    {a.applicantFirstName} {a.applicantLastName}
                    <span className="text-[var(--color-muted)]"> · {a.enquiryId} · Class {a.applyingForClass}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === 'new' ? 'default' : 'outline'}
              onClick={() => setMode('new')}
            >
              Create new tour
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'existing' ? 'default' : 'outline'}
              onClick={() => setMode('existing')}
            >
              Add to existing tour
            </Button>
          </div>

          {mode === 'existing' ? (
            <div className="space-y-2">
              <label className="text-sm font-medium">Scheduled tour</label>
              {loadingTours ? (
                <p className="text-sm text-[var(--color-muted)]">Loading tours…</p>
              ) : openTours.length === 0 ? (
                <p className="text-sm text-[var(--color-muted)]">
                  No open tours with enough free seats. Create a new tour instead.
                </p>
              ) : (
                <Select value={selectedTourId} onValueChange={setSelectedTourId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a tour" />
                  </SelectTrigger>
                  <SelectContent>
                    {openTours.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.title} · {t.type} · {new Date(t.visitDate).toLocaleDateString()} {t.visitTime}
                        {' '}({t.participants.length}/{t.capacity})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <Input label="Tour title" value={title} onChange={(e) => setTitle(e.target.value)} />
              <div>
                <label className="block text-sm font-medium mb-1.5">Visit type</label>
                <Select
                  value={type}
                  onValueChange={(v) => {
                    const next = v as CampusTourType
                    setType(next)
                    if (next === 'individual') {
                      setCapacity('1')
                      if (multi) {
                        setTitle(`Individual visits (${count})`)
                      }
                    } else {
                      setCapacity(String(Math.max(20, count)))
                      if (multi) setTitle(`Group campus tour (${count})`)
                    }
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="group">Group tour (all selected on one tour)</SelectItem>
                    <SelectItem value="individual">
                      {multi ? 'Individual (one private visit each)' : 'Individual'}
                    </SelectItem>
                  </SelectContent>
                </Select>
                {multi && type === 'individual' && (
                  <p className="text-xs text-[var(--color-muted)] mt-1">
                    Creates {count} separate individual campus visits on the same date/time.
                  </p>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Visit date" type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} required />
                <Input label="Visit time" type="time" value={visitTime} onChange={(e) => setVisitTime(e.target.value)} />
              </div>
              {type === 'group' && (
                <Input
                  label="Capacity"
                  type="number"
                  min={count}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
              )}
              <Input label="Meeting point" value={meetingPoint} onChange={(e) => setMeetingPoint(e.target.value)} placeholder="Main reception" />
              <Input label="Guide / host" value={guideName} onChange={(e) => setGuideName(e.target.value)} />
              <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={saving || (mode === 'existing' && !selectedTourId)}>
            {saving ? 'Saving…' : multi ? `Confirm for ${count}` : 'Confirm campus visit'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
