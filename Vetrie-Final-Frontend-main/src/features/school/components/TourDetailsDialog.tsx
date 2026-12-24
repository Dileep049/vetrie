import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  History,
  MapPin,
  Plus,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  TOUR_PARTICIPANT_STATUS_LABELS,
  type CampusTourParticipant,
  type TourParticipantStatus,
} from '../types/campusTour'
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

interface TourDetailsDialogProps {
  tourId: string | null
  onClose: () => void
  canManage?: boolean
}

export function TourDetailsDialog({
  tourId,
  onClose,
  canManage = true,
}: TourDetailsDialogProps) {
  const qc = useQueryClient()
  const { data: staffData } = useAcademicMappingTeachers({})
  const staffList = staffData?.staff ?? []

  const { data: tour, isLoading, isError, refetch } = useQuery({
    queryKey: [...schoolKeys.campusTours(), 'detail', tourId],
    queryFn: () => schoolService.getCampusTourById(tourId!),
    enabled: Boolean(tourId),
  })

  const [tab, setTab] = useState<'info' | 'participants' | 'attendance' | 'notes' | 'history'>('participants')
  const [busyId, setBusyId] = useState<string | null>(null)

  // Add participants sub-dialog
  const [addOpen, setAddOpen] = useState(false)
  const [addSearch, setAddSearch] = useState('')
  const [addPickId, setAddPickId] = useState('')
  const [addVisitors, setAddVisitors] = useState('2')

  const { data: eligibleToAdd = [] } = useQuery({
    queryKey: ['campus-tour-add-eligible', addSearch],
    queryFn: () => schoolService.getEligibleTourParticipants({ search: addSearch.trim() || undefined }),
    enabled: addOpen && Boolean(tourId),
  })

  // Mark Visited modal state
  const [visitModalParticipant, setVisitModalParticipant] = useState<CampusTourParticipant | null>(null)
  const [actualVisitDate, setActualVisitDate] = useState('')
  const [checkInTime, setCheckInTime] = useState('10:00')
  const [checkOutTime, setCheckOutTime] = useState('10:45')
  const [visitorCount, setVisitorCount] = useState('2')
  const [creName, setCreName] = useState('')
  const [parentFeedback, setParentFeedback] = useState('')
  const [interestLevel, setInterestLevel] = useState<'high' | 'medium' | 'low'>('high')
  const [questionsConcerns, setQuestionsConcerns] = useState('')
  const [visitNotes, setVisitNotes] = useState('')
  const [nextFollowUpDate, setNextFollowUpDate] = useState('')
  const [followUpRemarks, setFollowUpRemarks] = useState('')
  const [followUpExecutiveName, setFollowUpExecutiveName] = useState('')

  const invalidate = () => {
    void refetch()
    qc.invalidateQueries({ queryKey: schoolKeys.campusTours() })
    qc.invalidateQueries({ queryKey: schoolKeys.admissions({}) })
  }

  const updateParticipantStatus = async (
    participant: CampusTourParticipant,
    status: TourParticipantStatus,
    extra: Record<string, unknown> = {},
  ) => {
    if (!tour || !participant.participantId) return
    try {
      setBusyId(participant.participantId)
      await schoolService.updateCampusTourParticipantStatus(tour.id, participant.participantId, {
        status,
        ...extra,
      })
      toast.success(`Participant marked ${TOUR_PARTICIPANT_STATUS_LABELS[status]}`)
      invalidate()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to update status')
    } finally {
      setBusyId(null)
    }
  }

  const openMarkVisitedModal = (p: CampusTourParticipant) => {
    setVisitModalParticipant(p)
    setActualVisitDate(p.actualVisitDate?.slice(0, 10) || tour?.visitDate?.slice(0, 10) || new Date().toISOString().slice(0, 10))
    setCheckInTime(p.checkInTime || tour?.visitTime || '10:00')
    setCheckOutTime(p.checkOutTime || tour?.endTime || '10:45')
    setVisitorCount(String(p.visitorCount || 2))
    setCreName(p.creName || p.assignedCreName || tour?.assignedCreName || '')
    setParentFeedback(p.parentFeedback || '')
    setInterestLevel(p.interestLevel || 'high')
    setQuestionsConcerns(p.questionsConcerns || '')
    setVisitNotes(p.visitNotes || '')
    setNextFollowUpDate(p.nextFollowUpDate?.slice(0, 10) || '')
    setFollowUpRemarks(p.followUpRemarks || '')
    setFollowUpExecutiveName(p.followUpExecutiveName || p.assignedCreName || tour?.assignedCreName || '')
  }

  const submitMarkVisited = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!visitModalParticipant) return
    await updateParticipantStatus(visitModalParticipant, 'visited', {
      actualVisitDate,
      checkInTime,
      checkOutTime,
      visitorCount: Math.max(1, Number(visitorCount) || 1),
      creName: creName.trim() || undefined,
      parentFeedback: parentFeedback.trim() || undefined,
      interestLevel,
      questionsConcerns: questionsConcerns.trim() || undefined,
      visitNotes: visitNotes.trim() || undefined,
      nextFollowUpDate: nextFollowUpDate || undefined,
      followUpRemarks: followUpRemarks.trim() || undefined,
      followUpExecutiveName: followUpExecutiveName.trim() || undefined,
    })
    setVisitModalParticipant(null)
  }

  const handleAddParticipant = async () => {
    if (!tour || !addPickId) return
    const picked = eligibleToAdd.find((e) => e.participantId === addPickId)
    if (!picked) return
    try {
      setBusyId('add-participant')
      await schoolService.addCampusTourParticipants(
        tour.id,
        [
          {
            participantId: picked.participantId,
            admissionId: picked.admissionId,
            parentId: picked.parentId,
            visitorCount: Math.max(1, Number(addVisitors) || 1),
          },
        ],
        true,
      )
      toast.success('Participant added to tour')
      setAddOpen(false)
      setAddPickId('')
      invalidate()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to add participant')
    } finally {
      setBusyId(null)
    }
  }

  const participants = tour?.participants ?? []
  const visitedCount = participants.filter((p) => p.status === 'visited').length
  const confirmedCount = participants.filter((p) =>
    ['confirmed', 'checked_in', 'visited'].includes(p.status || ''),
  ).length

  return (
    <>
      <Dialog open={Boolean(tourId)} onOpenChange={(o) => { if (!o) onClose() }}>
        <DialogContent className="max-w-4xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader icon={<Building2 className="h-5 w-5" />}>
            <DialogTitle>{tour ? tour.title : 'Campus Tour Details'}</DialogTitle>
            <DialogDescription>
              {tour
                ? `${tour.visitDate?.slice(0, 10)} · ${tour.visitTime}${tour.endTime ? `–${tour.endTime}` : ''} · ${tour.type.toUpperCase()} Tour`
                : 'Inspect participants, record individual attendance & feedback, and review tour history.'}
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="py-10 text-center text-sm text-[var(--color-muted)]">
              Loading campus tour details...
            </div>
          ) : isError || !tour ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
              Unable to load tour details.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top Stats Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D5E6F2] bg-[#F5FAFD] p-3.5 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <Badge variant="outline" className="capitalize bg-white">{tour.status}</Badge>
                  <span className="inline-flex items-center gap-1 text-[#082B4C]">
                    <Users className="h-3.5 w-3.5 text-[#008C95]" />
                    <strong>{participants.length}</strong> families · Capacity: <strong>{tour.capacity}</strong>
                  </span>
                  <span className="text-emerald-700 font-semibold">
                    Confirmed: {confirmedCount} · Visited: {visitedCount}
                  </span>
                </div>
                {canManage && (
                  <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add Participants
                  </Button>
                )}
              </div>

              {/* Navigation Tabs */}
              <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-border)] pb-2">
                {[
                  { key: 'participants', label: `Participants (${participants.length})` },
                  { key: 'info', label: 'Tour Info' },
                  { key: 'attendance', label: 'Attendance Summary' },
                  { key: 'notes', label: 'Visit Notes & Follow-ups' },
                  { key: 'history', label: `History (${tour.history?.length || 0})` },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key as typeof tab)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      tab === t.key
                        ? 'bg-[#082B4C] text-white'
                        : 'bg-[var(--color-surface-subtle)] text-[#52677D] hover:text-[#082B4C]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === 'info' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-[#E2EFF7] bg-white p-3.5 space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 font-semibold text-[#082B4C]">
                      <Calendar className="h-3.5 w-3.5 text-[#008C95]" />
                      {tour.visitDate?.slice(0, 10)} · {tour.visitTime}
                      {tour.endTime ? ` – ${tour.endTime}` : ''}
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-[#52677D] block">
                      <MapPin className="h-3.5 w-3.5 text-[#008C95]" />
                      Meeting Point: {tour.meetingPoint || 'Main Reception'}
                    </p>
                    <p className="text-[#52677D]">Campus: {tour.campus || 'Main Campus'}</p>
                  </div>
                  <div className="rounded-xl border border-[#E2EFF7] bg-white p-3.5 space-y-1.5">
                    <p className="text-[#082B4C]">
                      Assigned CRE: <strong>{tour.assignedCreName || 'Unassigned'}</strong>
                    </p>
                    <p className="text-[#082B4C]">
                      Tour Guide: <strong>{tour.guideName || 'Unassigned'}</strong>
                    </p>
                    {tour.instructions && (
                      <p className="text-[#52677D]">Instructions: {tour.instructions}</p>
                    )}
                  </div>
                </div>
              )}

              {tab === 'participants' && (
                <div className="space-y-2.5">
                  {participants.length === 0 ? (
                    <div className="rounded-xl border border-dashed p-6 text-center text-xs text-[var(--color-muted)]">
                      No participants added to this tour yet.
                    </div>
                  ) : (
                    participants.map((p) => {
                      const status = (p.status || 'invited') as TourParticipantStatus
                      const isBusy = busyId === p.participantId
                      return (
                        <div
                          key={p.participantId || p.parentName}
                          className="rounded-2xl border border-[#D5E6F2] bg-white p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-sm text-[#082B4C]">
                                  {p.parentName}
                                </span>
                                {p.applicantName && (
                                  <span className="text-xs text-[#52677D]">
                                    (Student: {p.applicantName})
                                  </span>
                                )}
                                <Badge variant="outline" className="text-[11px]">
                                  {TOUR_PARTICIPANT_STATUS_LABELS[status] || status}
                                </Badge>
                                <Badge variant="secondary" className="text-[11px]">
                                  {p.visitorCount || 1} visitor(s)
                                </Badge>
                              </div>
                              <p className="text-xs text-[#52677D] mt-0.5">
                                {p.enquiryId || p.applicationNumber || p.parentId || 'Guest'}
                                {p.applyingForClass ? ` · ${p.applyingForClass}` : ''}
                                {p.mobile ? ` · ${p.mobile}` : ''}
                                {p.admissionStage ? ` · Stage: ${p.admissionStage.replace(/_/g, ' ')}` : ''}
                              </p>
                            </div>
                          </div>

                          {canManage && p.participantId && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#EDF4FA]">
                              {status !== 'confirmed' && status !== 'visited' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => void updateParticipantStatus(p, 'confirmed')}
                                >
                                  Confirm
                                </Button>
                              )}
                              {status !== 'checked_in' && status !== 'visited' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void updateParticipantStatus(p, 'checked_in', {
                                      checkInTime: new Date().toTimeString().slice(0, 5),
                                    })
                                  }
                                >
                                  <Clock className="h-3 w-3 mr-1" /> Check In
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => openMarkVisitedModal(p)}
                              >
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                {status === 'visited' ? 'Edit Visit Feedback' : 'Mark Visited'}
                              </Button>
                              {status !== 'no_show' && status !== 'visited' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="text-amber-700"
                                  disabled={isBusy}
                                  onClick={() => void updateParticipantStatus(p, 'no_show')}
                                >
                                  No Show
                                </Button>
                              )}
                              {status !== 'rescheduled' && status !== 'visited' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={isBusy}
                                  onClick={() => void updateParticipantStatus(p, 'rescheduled')}
                                >
                                  Reschedule
                                </Button>
                              )}
                              {status !== 'cancelled' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="text-rose-600"
                                  disabled={isBusy}
                                  onClick={() => void updateParticipantStatus(p, 'cancelled')}
                                >
                                  <XCircle className="h-3 w-3 mr-1" /> Cancel
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>
              )}

              {tab === 'attendance' && (
                <div className="space-y-2 text-xs">
                  {participants.map((p) => (
                    <div
                      key={p.participantId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2EFF7] bg-white px-3.5 py-2.5"
                    >
                      <div>
                        <p className="font-semibold text-[#082B4C]">
                          {p.parentName} {p.applicantName ? `— ${p.applicantName}` : ''}
                        </p>
                        <p className="text-[#52677D]">
                          Check-in: {p.checkInTime || '—'} · Check-out: {p.checkOutTime || '—'} · Visitors: {p.visitorCount || 1}
                        </p>
                      </div>
                      <Badge variant="outline">
                        {TOUR_PARTICIPANT_STATUS_LABELS[(p.status || 'invited') as TourParticipantStatus] || p.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'notes' && (
                <div className="space-y-2.5">
                  {participants.filter((p) => p.visitNotes || p.parentFeedback || p.followUpRemarks).length === 0 ? (
                    <p className="text-xs text-center py-6 text-[var(--color-muted)]">
                      No participant feedback or CRE follow-up notes recorded yet. Use &quot;Mark Visited&quot; on a participant to record structured visit feedback.
                    </p>
                  ) : (
                    participants
                      .filter((p) => p.visitNotes || p.parentFeedback || p.followUpRemarks)
                      .map((p) => (
                        <div key={p.participantId} className="rounded-xl border border-[#D5E6F2] bg-white p-3.5 text-xs space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#082B4C]">
                              {p.parentName} {p.applicantName ? `(${p.applicantName})` : ''}
                            </span>
                            {p.interestLevel && (
                              <Badge variant="secondary" className="capitalize">
                                Interest: {p.interestLevel}
                              </Badge>
                            )}
                          </div>
                          {p.parentFeedback && <p><strong>Parent Feedback:</strong> {p.parentFeedback}</p>}
                          {p.questionsConcerns && <p><strong>Questions / Concerns:</strong> {p.questionsConcerns}</p>}
                          {p.visitNotes && <p className="text-[#52677D]"><strong>CRE Private Note:</strong> {p.visitNotes}</p>}
                          {(p.nextFollowUpDate || p.followUpRemarks) && (
                            <p className="text-[#008C95]">
                              <strong>Next Follow-up:</strong> {p.nextFollowUpDate?.slice(0, 10) || 'Scheduled'} — {p.followUpRemarks}
                            </p>
                          )}
                        </div>
                      ))
                  )}
                </div>
              )}

              {tab === 'history' && (
                <div className="space-y-2">
                  {(tour.history ?? []).length === 0 ? (
                    <p className="text-xs text-center py-6 text-[var(--color-muted)]">No tour audit logs yet.</p>
                  ) : (
                    tour.history!.map((h) => (
                      <div key={h.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                        <span className="inline-flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5 text-[#008C95]" />
                          <strong>{h.action}:</strong> {h.detail}
                        </span>
                        <span className="text-[var(--color-muted)]">{h.actor}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark Visited & Structured Feedback Dialog */}
      <Dialog
        open={Boolean(visitModalParticipant)}
        onOpenChange={(o) => { if (!o) setVisitModalParticipant(null) }}
      >
        <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader icon={<UserCheck className="h-5 w-5" />}>
            <DialogTitle>Record Campus Visit Completion</DialogTitle>
            <DialogDescription>
              Log private attendance, feedback, and next follow-up for {visitModalParticipant?.parentName}. Recording this tour visit does not alter the student&apos;s admissions stage.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void submitMarkVisited(e)} className="space-y-3 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input label="Actual Visit Date" type="date" value={actualVisitDate} onChange={(e) => setActualVisitDate(e.target.value)} required />
              <Input label="Check-in Time" type="time" value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} />
              <Input label="Check-out Time" type="time" value={checkOutTime} onChange={(e) => setCheckOutTime(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input label="Visitor Count" type="number" min={1} max={15} value={visitorCount} onChange={(e) => setVisitorCount(e.target.value)} />
              <Select value={creName || '__none__'} onValueChange={(v) => setCreName(v === '__none__' ? '' : v)}>
                <SelectTrigger label="Attending CRE"><SelectValue placeholder="CRE" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Unassigned</SelectItem>
                  {staffList.map((s) => (
                    <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={interestLevel} onValueChange={(v) => setInterestLevel(v as 'high' | 'medium' | 'low')}>
                <SelectTrigger label="Interest Level"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="high">High Interest</SelectItem>
                  <SelectItem value="medium">Medium Interest</SelectItem>
                  <SelectItem value="low">Low Interest</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Textarea label="Parent Feedback" rows={2} value={parentFeedback} onChange={(e) => setParentFeedback(e.target.value)} />
            <Textarea label="Questions / Concerns" rows={2} value={questionsConcerns} onChange={(e) => setQuestionsConcerns(e.target.value)} />
            <Textarea label="Private CRE Visit Notes" rows={2} value={visitNotes} onChange={(e) => setVisitNotes(e.target.value)} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Next Follow-up Date" type="date" value={nextFollowUpDate} onChange={(e) => setNextFollowUpDate(e.target.value)} />
              <Input label="Follow-up Executive" value={followUpExecutiveName} onChange={(e) => setFollowUpExecutiveName(e.target.value)} />
            </div>
            <Input label="Follow-up Remarks" value={followUpRemarks} onChange={(e) => setFollowUpRemarks(e.target.value)} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setVisitModalParticipant(null)}>Cancel</Button>
              <Button type="submit" isLoading={Boolean(busyId)}>Save Visit Completion</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add More Participants Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader icon={<Users className="h-5 w-5" />}>
            <DialogTitle>Add Participant to Tour</DialogTitle>
            <DialogDescription>
              Invite an enquiry, applicant, or existing parent to {tour?.title}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <Input
              label="Search Family / Applicant"
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
              placeholder="Name, phone, enquiry ID..."
            />
            <Select value={addPickId || undefined} onValueChange={setAddPickId}>
              <SelectTrigger label="Select Participant">
                <SelectValue placeholder="Choose participant..." />
              </SelectTrigger>
              <SelectContent>
                {eligibleToAdd
                  .filter((e) => !participants.some((p) => p.participantId === e.participantId))
                  .map((e) => (
                    <SelectItem key={e.participantId} value={e.participantId}>
                      {e.parentName} {e.applicantName ? `— ${e.applicantName}` : ''} ({e.enquiryId || e.parentId})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Input
              label="Number of Visitors"
              type="number"
              min={1}
              max={10}
              value={addVisitors}
              onChange={(e) => setAddVisitors(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button
              type="button"
              isLoading={busyId === 'add-participant'}
              disabled={!addPickId}
              onClick={() => void handleAddParticipant()}
            >
              Add to Tour
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
