import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { MapPin, Plus, Trash2, Users } from 'lucide-react'
import type { CampusTour } from '@/features/school/types/campusTour'
import { schoolService } from '@/features/school/services/schoolService'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'

export function CampusToursPanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const scope = useTenantScope()
  const [tours, setTours] = useState<CampusTour[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const [title, setTitle] = useState('Group Campus Tour')
  const [type, setType] = useState<'group' | 'individual'>('group')
  const [visitDate, setVisitDate] = useState('')
  const [visitTime, setVisitTime] = useState('10:00')
  const [capacity, setCapacity] = useState('20')
  const [meetingPoint, setMeetingPoint] = useState('')
  const [guideName, setGuideName] = useState('')
  const [notes, setNotes] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await schoolService.getCampusTours({
        ...scope,
        limit: 50,
        sortBy: 'visitDate',
        sortOrder: 'asc',
      })
      setTours(res.data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load campus tours')
    } finally {
      setLoading(false)
    }
  }, [scope.tenantId, scope.schoolId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  const createTour = async () => {
    if (!visitDate) {
      toast.error('Visit date is required')
      return
    }
    setSaving(true)
    try {
      await schoolService.createCampusTour({
        ...scope,
        title: title.trim() || (type === 'group' ? 'Group Campus Tour' : 'Individual Campus Visit'),
        type,
        visitDate: new Date(visitDate).toISOString(),
        visitTime,
        capacity: type === 'individual' ? 1 : Number(capacity) || 20,
        meetingPoint: meetingPoint.trim() || undefined,
        guideName: guideName.trim() || undefined,
        notes: notes.trim() || undefined,
      })
      toast.success('Campus tour created')
      setCreateOpen(false)
      setTitle('Group Campus Tour')
      setType('group')
      setVisitDate('')
      setVisitTime('10:00')
      setCapacity('20')
      setMeetingPoint('')
      setGuideName('')
      setNotes('')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create tour')
    } finally {
      setSaving(false)
    }
  }

  const removeApplicant = async (tourId: string, admissionId: string, name?: string) => {
    try {
      await schoolService.removeCampusTourApplicant(tourId, admissionId)
      toast.success(name ? `Removed ${name}` : 'Applicant removed')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove applicant')
    }
  }

  const deleteTour = async (tourId: string) => {
    try {
      await schoolService.deleteCampusTour(tourId)
      toast.success('Tour deleted')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete tour')
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4 py-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold flex items-center gap-2">
              <MapPin className="size-4 text-[var(--color-primary)]" />
              Campus Tours
            </h3>
            <p className="text-sm text-[var(--color-muted)] mt-1">
              Create group or individual visits and add Interested applicants from the table.
            </p>
          </div>
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4 mr-1.5" />
            New tour
          </Button>
        </div>

        {loading ? (
          <p className="text-sm text-[var(--color-muted)]">Loading tours…</p>
        ) : tours.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No campus tours yet.</p>
        ) : (
          <div className="space-y-3">
            {tours.map((tour) => (
              <div
                key={tour.id}
                className="rounded-xl border border-[var(--color-border)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{tour.title}</p>
                      <Badge variant="secondary" className="capitalize">{tour.type}</Badge>
                      <Badge variant={tour.status === 'scheduled' ? 'default' : 'outline'} className="capitalize">
                        {tour.status}
                      </Badge>
                    </div>
                    <p className="text-sm text-[var(--color-muted)] mt-1">
                      {formatDate(tour.visitDate)} · {tour.visitTime}
                      {tour.meetingPoint ? ` · ${tour.meetingPoint}` : ''}
                      {tour.guideName ? ` · Guide: ${tour.guideName}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-[var(--color-muted)]">
                    <Users className="size-4" />
                    {tour.participants.length}/{tour.capacity}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-[var(--color-danger)]"
                      onClick={() => void deleteTour(tour.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>

                {tour.participants.length === 0 ? (
                  <p className="text-xs text-[var(--color-muted)]">No applicants assigned yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {tour.participants.map((p) => (
                      <li
                        key={p.admissionId}
                        className="flex items-center justify-between gap-2 text-sm rounded-lg bg-slate-50 px-3 py-2"
                      >
                        <div>
                          <span className="font-medium">{p.applicantName}</span>
                          <span className="text-[var(--color-muted)]">
                            {' '}· {p.enquiryId}
                            {p.applyingForClass ? ` · Class ${p.applyingForClass}` : ''}
                            {p.parentName ? ` · ${p.parentName}` : ''}
                          </span>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => void removeApplicant(tour.id, p.admissionId, p.applicantName)}
                        >
                          Remove
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New campus tour</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <div>
              <label className="block text-sm font-medium mb-1.5">Type</label>
              <Select
                value={type}
                onValueChange={(v) => {
                  const next = v as 'group' | 'individual'
                  setType(next)
                  setCapacity(next === 'individual' ? '1' : '20')
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="group">Group</SelectItem>
                  <SelectItem value="individual">Individual</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Date" type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
              <Input label="Time" type="time" value={visitTime} onChange={(e) => setVisitTime(e.target.value)} />
            </div>
            {type === 'group' && (
              <Input label="Capacity" type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
            )}
            <Input label="Meeting point" value={meetingPoint} onChange={(e) => setMeetingPoint(e.target.value)} />
            <Input label="Guide" value={guideName} onChange={(e) => setGuideName(e.target.value)} />
            <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="button" onClick={() => void createTour()} disabled={saving}>
              {saving ? 'Creating…' : 'Create tour'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
