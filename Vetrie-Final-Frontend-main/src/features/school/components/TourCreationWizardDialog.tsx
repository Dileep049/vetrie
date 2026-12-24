import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Search,
  Users,
} from 'lucide-react'
import toast from 'react-hot-toast'
import type { CampusTourType, EligibleTourParticipant } from '../types/campusTour'
import { schoolKeys, useAcademicMappingTeachers } from '../hooks/useSchool'
import { schoolService } from '../services/schoolService'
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
  Textarea,
} from '@/components/ui'

interface TourCreationWizardDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: () => void
}

interface SelectedParticipantEntry {
  participant: EligibleTourParticipant
  visitorCount: number
}

export function TourCreationWizardDialog({
  open,
  onOpenChange,
  onCreated,
}: TourCreationWizardDialogProps) {
  const qc = useQueryClient()
  const { data: staffData } = useAcademicMappingTeachers({})
  const staffList = staffData?.staff ?? []

  const [step, setStep] = useState<1 | 2 | 3>(1)

  // Step 1: Tour Info
  const [title, setTitle] = useState('Campus Open Tour')
  const [type, setType] = useState<CampusTourType>('group')
  const [visitDate, setVisitDate] = useState('')
  const [visitTime, setVisitTime] = useState('10:00')
  const [endTime, setEndTime] = useState('11:00')
  const [capacity, setCapacity] = useState('20')
  const [meetingPoint, setMeetingPoint] = useState('Main Reception Lobby')
  const [campus, setCampus] = useState('')
  const [assignedCreId, setAssignedCreId] = useState('')
  const [assignedCreName, setAssignedCreName] = useState('')
  const [guideId, setGuideId] = useState('')
  const [guideName, setGuideName] = useState('')
  const [description, setDescription] = useState('')
  const [instructions, setInstructions] = useState('')
  const [notes, setNotes] = useState('')

  // Step 2: Eligible Participants
  const [search, setSearch] = useState('')
  const [sourceFilter, setSourceFilter] = useState<'all' | 'admission' | 'parent'>('all')
  const [gradeFilter, setGradeFilter] = useState('')
  const [selectedMap, setSelectedMap] = useState<Record<string, SelectedParticipantEntry>>({})
  const [allowWaitlist, setAllowWaitlist] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10)
    setStep(1)
    setTitle('Campus Open Tour')
    setType('group')
    setVisitDate(tomorrow)
    setVisitTime('10:00')
    setEndTime('11:00')
    setCapacity('20')
    setMeetingPoint('Main Reception Lobby')
    setCampus('')
    setAssignedCreId('')
    setAssignedCreName('')
    setGuideId('')
    setGuideName('')
    setDescription('')
    setInstructions('')
    setNotes('')
    setSearch('')
    setSourceFilter('all')
    setGradeFilter('')
    setSelectedMap({})
    setAllowWaitlist(true)
  }, [open])

  const { data: eligibleList = [], isFetching: loadingEligible } = useQuery({
    queryKey: ['campus-tour-eligible', search, sourceFilter, gradeFilter],
    queryFn: () =>
      schoolService.getEligibleTourParticipants({
        search: search.trim() || undefined,
      }),
    enabled: open,
  })

  const filteredEligible = useMemo(() => {
    return eligibleList.filter((item) => {
      if (sourceFilter !== 'all' && item.participantType !== sourceFilter) return false
      if (
        gradeFilter.trim() &&
        !(item.applyingForClass || '').toLowerCase().includes(gradeFilter.trim().toLowerCase())
      ) {
        return false
      }
      return true
    })
  }, [eligibleList, sourceFilter, gradeFilter])

  const selectedEntries = useMemo(() => Object.values(selectedMap), [selectedMap])
  const numericCapacity = Math.max(1, Number(capacity) || 1)
  const totalSelectedVisitors = useMemo(
    () => selectedEntries.reduce((sum, e) => sum + Math.max(1, e.visitorCount || 1), 0),
    [selectedEntries],
  )
  const confirmedSeats = Math.min(numericCapacity, totalSelectedVisitors)
  const waitlistedVisitors = Math.max(0, totalSelectedVisitors - numericCapacity)
  const remainingSeats = Math.max(0, numericCapacity - totalSelectedVisitors)

  const toggleParticipant = (p: EligibleTourParticipant) => {
    setSelectedMap((prev) => {
      const next = { ...prev }
      if (next[p.participantId]) {
        delete next[p.participantId]
      } else {
        next[p.participantId] = { participant: p, visitorCount: 2 }
      }
      return next
    })
  }

  const updateVisitorCount = (participantId: string, val: number) => {
    setSelectedMap((prev) => {
      if (!prev[participantId]) return prev
      return {
        ...prev,
        [participantId]: {
          ...prev[participantId],
          visitorCount: Math.max(1, Math.min(10, val)),
        },
      }
    })
  }

  const handleSave = async (status: 'draft' | 'scheduled') => {
    if (!title.trim() || !visitDate) {
      toast.error('Please enter a Tour Title and Visit Date.')
      setStep(1)
      return
    }
    if (waitlistedVisitors > 0 && !allowWaitlist) {
      toast.error('Total visitors exceed tour capacity. Enable waitlist or reduce participants.')
      setStep(2)
      return
    }
    try {
      setSubmitting(true)
      await schoolService.createCampusTour({
        title: title.trim(),
        type,
        visitDate,
        visitTime,
        endTime: endTime || undefined,
        capacity: numericCapacity,
        meetingPoint: meetingPoint.trim() || undefined,
        campus: campus.trim() || undefined,
        assignedCreId: assignedCreId || undefined,
        assignedCreName: assignedCreName || undefined,
        guideId: guideId || undefined,
        guideName: guideName || undefined,
        description: description.trim() || undefined,
        instructions: instructions.trim() || undefined,
        notes: notes.trim() || undefined,
        status,
        allowWaitlist,
        participants: selectedEntries.map((entry) => ({
          participantId: entry.participant.participantId,
          admissionId: entry.participant.admissionId,
          parentId: entry.participant.parentId,
          visitorCount: entry.visitorCount,
        })),
      })
      toast.success(status === 'draft' ? 'Campus tour saved as draft' : 'Campus tour scheduled')
      qc.invalidateQueries({ queryKey: schoolKeys.campusTours() })
      onCreated?.()
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to create campus tour')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader icon={<Building2 className="h-5 w-5" />}>
          <DialogTitle>Schedule Campus Tour — Step {step} of 3</DialogTitle>
          <DialogDescription>
            {step === 1
              ? 'Configure tour date, capacity, assigned CRE, tour guide, and meeting instructions.'
              : step === 2
                ? 'Select enquiries, applicants, or existing parents to invite with capacity tracking.'
                : 'Review tour details and selected participants before saving draft or scheduling.'}
          </DialogDescription>
        </DialogHeader>

        {/* Stepper Header */}
        <div className="flex items-center gap-2 rounded-xl border border-[#D5E6F2] bg-[#F5FAFD] p-2 text-xs font-semibold">
          {[
            { num: 1 as const, label: '1. Tour Info' },
            { num: 2 as const, label: `2. Add Parents / Applicants (${selectedEntries.length})` },
            { num: 3 as const, label: '3. Review & Save' },
          ].map((item) => (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num)}
              className={`flex-1 rounded-lg px-3 py-2 text-center transition-colors ${
                step === item.num
                  ? 'bg-[#082B4C] text-white'
                  : step > item.num
                    ? 'bg-[#008C95]/10 text-[#008C95]'
                    : 'text-[#52677D]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Tour Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
              <Select
                value={type}
                onValueChange={(v) => {
                  const next = v as CampusTourType
                  setType(next)
                  if (next === 'individual' && Number(capacity) > 5) setCapacity('1')
                }}
              >
                <SelectTrigger label="Tour Type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="group">Group Campus Tour</SelectItem>
                  <SelectItem value="individual">Individual Tour</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Input
                label="Visit Date"
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                leftIcon={<Calendar className="h-4 w-4" />}
                required
              />
              <Input
                label="Start Time"
                type="time"
                value={visitTime}
                onChange={(e) => setVisitTime(e.target.value)}
                leftIcon={<Clock className="h-4 w-4" />}
                required
              />
              <Input
                label="End Time"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
              <Input
                label="Max Seats / Visitors"
                type="number"
                min={1}
                max={200}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                leftIcon={<Users className="h-4 w-4" />}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                value={assignedCreId || '__none__'}
                onValueChange={(val) => {
                  if (val === '__none__') {
                    setAssignedCreId('')
                    setAssignedCreName('')
                    return
                  }
                  const s = staffList.find((x) => x.id === val)
                  setAssignedCreId(val)
                  setAssignedCreName(s?.name || '')
                }}
              >
                <SelectTrigger label="Assigned CRE">
                  <SelectValue placeholder="Select CRE staff..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Unassigned</SelectItem>
                  {staffList.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} [{s.employeeId}]
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={guideId || '__none__'}
                onValueChange={(val) => {
                  if (val === '__none__') {
                    setGuideId('')
                    setGuideName('')
                    return
                  }
                  const s = staffList.find((x) => x.id === val)
                  setGuideId(val)
                  setGuideName(s?.name || '')
                }}
              >
                <SelectTrigger label="Tour Guide">
                  <SelectValue placeholder="Select tour guide..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Unassigned</SelectItem>
                  {staffList.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} [{s.employeeId}]
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Meeting Point"
                value={meetingPoint}
                onChange={(e) => setMeetingPoint(e.target.value)}
                leftIcon={<MapPin className="h-4 w-4" />}
              />
              <Input
                label="Campus"
                value={campus}
                onChange={(e) => setCampus(e.target.value)}
                placeholder="e.g. Main Campus"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Textarea
                label="Tour Description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <Textarea
                label="Visitor Instructions"
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Bring photo ID, arrive 10 mins early..."
              />
            </div>
            <Input
              label="Internal Staff Notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3 py-1">
            {/* Capacity Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-xl border border-[#D5E6F2] bg-white p-2.5">
                <span className="text-[#52677D]">Capacity</span>
                <p className="text-base font-bold text-[#082B4C]">{numericCapacity}</p>
              </div>
              <div className="rounded-xl border border-[#D5E6F2] bg-white p-2.5">
                <span className="text-[#52677D]">Total Visitors Selected</span>
                <p className="text-base font-bold text-[#008C95]">{totalSelectedVisitors}</p>
              </div>
              <div className="rounded-xl border border-[#D5E6F2] bg-white p-2.5">
                <span className="text-[#52677D]">Confirmed Seats</span>
                <p className="text-base font-bold text-emerald-700">{confirmedSeats}</p>
              </div>
              <div className="rounded-xl border border-[#D5E6F2] bg-white p-2.5">
                <span className="text-[#52677D]">
                  {waitlistedVisitors > 0 ? 'Waitlisted Visitors' : 'Remaining Seats'}
                </span>
                <p className={`text-base font-bold ${waitlistedVisitors > 0 ? 'text-amber-600' : 'text-[#082B4C]'}`}>
                  {waitlistedVisitors > 0 ? waitlistedVisitors : remainingSeats}
                </p>
              </div>
            </div>

            {waitlistedVisitors > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Selected visitors exceed tour capacity ({numericCapacity}). Extra participants can join the waitlist.
                </span>
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowWaitlist}
                    onChange={(e) => setAllowWaitlist(e.target.checked)}
                  />
                  Allow Waitlist
                </label>
              </div>
            )}

            {/* Filter Eligible Participants */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <div className="sm:col-span-2">
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search parent, child, mobile, enquiry ID..."
                  leftIcon={<Search className="h-4 w-4" />}
                />
              </div>
              <Select
                value={sourceFilter}
                onValueChange={(v) => setSourceFilter(v as 'all' | 'admission' | 'parent')}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sources</SelectItem>
                  <SelectItem value="admission">Enquiries &amp; Admissions</SelectItem>
                  <SelectItem value="parent">Existing Parents</SelectItem>
                </SelectContent>
              </Select>
              <Input
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                placeholder="Filter grade..."
              />
            </div>

            {/* Participant Multi-select Table */}
            <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {loadingEligible ? (
                <p className="text-xs text-center py-6 text-[var(--color-muted)]">
                  Loading eligible families and applicants...
                </p>
              ) : filteredEligible.length === 0 ? (
                <p className="text-xs text-center py-6 text-[var(--color-muted)]">
                  No eligible enquiries, admissions, or parents match the filter.
                </p>
              ) : (
                filteredEligible.map((item) => {
                  const chosen = selectedMap[item.participantId]
                  return (
                    <div
                      key={item.participantId}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition-colors ${
                        chosen
                          ? 'border-[#008C95] bg-[#008C95]/5'
                          : 'border-[#E2EFF7] bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleParticipant(item)}
                        className="flex items-start gap-2.5 text-left flex-1 min-w-[200px]"
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            chosen
                              ? 'border-[#008C95] bg-[#008C95] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {chosen && <Check className="h-3 w-3" />}
                        </span>
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#082B4C]">{item.parentName}</span>
                            {item.applicantName && (
                              <span className="text-[#52677D]">· {item.applicantName}</span>
                            )}
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {item.admissionStage?.replace(/_/g, ' ') || item.participantType}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-[#52677D]">
                            {item.enquiryId || item.applicationNumber || item.parentId}
                            {item.applyingForClass ? ` · ${item.applyingForClass}` : ''}
                            {item.mobile ? ` · ${item.mobile}` : ''}
                          </p>
                        </div>
                      </button>

                      {chosen && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[#52677D]">Visitors:</span>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={chosen.visitorCount}
                            onChange={(e) =>
                              updateVisitorCount(item.participantId, Number(e.target.value) || 1)
                            }
                            className="w-14 rounded-lg border border-[#BFD7E6] bg-white px-2 py-1 text-xs font-semibold text-center"
                          />
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 py-1">
            <div className="rounded-2xl border border-[#D5E6F2] bg-[#F5FAFD] p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[#52677D]">Tour Title</span>
                <p className="font-bold text-[#082B4C]">{title}</p>
              </div>
              <div>
                <span className="text-[#52677D]">Type</span>
                <p className="font-bold capitalize text-[#082B4C]">{type}</p>
              </div>
              <div>
                <span className="text-[#52677D]">Schedule</span>
                <p className="font-bold text-[#082B4C]">
                  {visitDate} · {visitTime}{endTime ? ` – ${endTime}` : ''}
                </p>
              </div>
              <div>
                <span className="text-[#52677D]">Capacity / Visitors</span>
                <p className="font-bold text-[#008C95]">
                  {totalSelectedVisitors} visitors / {numericCapacity} seats
                </p>
              </div>
              <div>
                <span className="text-[#52677D]">Assigned CRE</span>
                <p className="font-semibold text-[#082B4C]">{assignedCreName || 'Unassigned'}</p>
              </div>
              <div>
                <span className="text-[#52677D]">Tour Guide</span>
                <p className="font-semibold text-[#082B4C]">{guideName || 'Unassigned'}</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[#52677D]">
                Selected Participants ({selectedEntries.length})
              </p>
              {selectedEntries.length === 0 ? (
                <p className="text-xs text-[var(--color-muted)] rounded-xl border border-dashed p-4 text-center">
                  No participants selected yet. You can save and add participants later from Tour Details.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {selectedEntries.map((entry, idx) => (
                    <div
                      key={entry.participant.participantId}
                      className="flex items-center justify-between rounded-xl border border-[#E2EFF7] bg-white px-3 py-2 text-xs"
                    >
                      <span>
                        <strong>{idx + 1}. {entry.participant.parentName}</strong>
                        {entry.participant.applicantName ? ` — ${entry.participant.applicantName}` : ''}
                      </span>
                      <Badge variant="outline">
                        {entry.visitorCount} visitor(s)
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
              >
                <ChevronLeft className="h-4 w-4 mr-1" /> Back
              </Button>
            )}
          </div>

          <div className="flex gap-2">
            {step < 3 ? (
              <Button
                type="button"
                onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
              >
                Next <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => void handleSave('draft')}
                >
                  Save Draft
                </Button>
                <Button
                  type="button"
                  isLoading={submitting}
                  onClick={() => void handleSave('scheduled')}
                >
                  Save &amp; Schedule
                </Button>
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
