import { useEffect, useState } from 'react'
import { Calendar, CheckCircle2, Clock, MapPin, UserCheck, Users } from 'lucide-react'
import type { ParentVisitRecord, VisitPurpose, VisitStatus } from '../types/parent'
import {
  useAcademicMappingTeachers,
  useCampusTourEligibleParticipants,
  useParentVisitMutations,
  useSchoolClasses,
} from '../hooks/useSchool'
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

const VISIT_PURPOSE_OPTIONS: Array<{ value: VisitPurpose; label: string }> = [
  { value: 'campus_tour', label: 'Campus Tour' },
  { value: 'admission_enquiry', label: 'Admission Enquiry' },
  { value: 'counselling', label: 'Counselling' },
  { value: 'document_submission', label: 'Document Submission' },
  { value: 'fee_discussion', label: 'Fee Discussion' },
  { value: 'academic_discussion', label: 'Academic Discussion' },
  { value: 'principal_meeting', label: 'Principal Meeting' },
  { value: 'other', label: 'Other' },
]

export interface VisitPrefillContext {
  parentId?: string
  familyId?: string
  admissionId?: string
  enquiryId?: string
  applicationNumber?: string
  parentName?: string
  studentName?: string
  mobile?: string
  email?: string
  interestedClass?: string
  assignedCreId?: string
  assignedCreName?: string
  campus?: string
}

interface ScheduleParentVisitDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  prefill?: VisitPrefillContext
  visit?: ParentVisitRecord | null
  initialWalkIn?: boolean
  onSaved?: () => void
}

export function ScheduleParentVisitDialog({
  open,
  onOpenChange,
  prefill,
  visit,
  initialWalkIn = false,
  onSaved,
}: ScheduleParentVisitDialogProps) {
  const { create, update } = useParentVisitMutations()
  const { data: staffData } = useAcademicMappingTeachers({})
  const { data: classesData } = useSchoolClasses({ limit: 100, status: 'active' })
  const { data: eligibleParticipants = [] } = useCampusTourEligibleParticipants({
    enabled: open && !visit && !prefill?.admissionId && !prefill?.parentId,
  })

  const staffList = staffData?.staff ?? []
  const classes = classesData?.data ?? []

  const [isWalkIn, setIsWalkIn] = useState(initialWalkIn)
  const [parentName, setParentName] = useState('')
  const [studentName, setStudentName] = useState('')
  const [mobile, setMobile] = useState('')
  const [email, setEmail] = useState('')
  const [interestedClass, setInterestedClass] = useState('')
  const [visitDate, setVisitDate] = useState('')
  const [visitTime, setVisitTime] = useState('10:00')
  const [endTime, setEndTime] = useState('10:45')
  const [purpose, setPurpose] = useState<VisitPurpose>('campus_tour')
  const [visitStatus, setVisitStatus] = useState<VisitStatus>('scheduled')
  const [selectedAdmissionId, setSelectedAdmissionId] = useState('')
  const [selectedParentId, setSelectedParentId] = useState('')
  const [selectedFamilyId, setSelectedFamilyId] = useState('')
  const [selectedEnquiryId, setSelectedEnquiryId] = useState('')
  const [assignedCreId, setAssignedCreId] = useState('')
  const [assignedCreName, setAssignedCreName] = useState('')
  const [assignedStaffId, setAssignedStaffId] = useState('')
  const [assignedStaffName, setAssignedStaffName] = useState('')
  const [meetingLocation, setMeetingLocation] = useState('Admissions Reception')
  const [campus, setCampus] = useState('')
  const [visitorCount, setVisitorCount] = useState('2')
  const [additionalNotes, setAdditionalNotes] = useState('')

  // Walk-in / Completed Visit details
  const [checkInTime, setCheckInTime] = useState('')
  const [checkOutTime, setCheckOutTime] = useState('')
  const [feedback, setFeedback] = useState('')
  const [interestLevel, setInterestLevel] = useState<'high' | 'medium' | 'low'>('high')
  const [questionsConcerns, setQuestionsConcerns] = useState('')
  const [nextFollowUpDate, setNextFollowUpDate] = useState('')
  const [followUpRemarks, setFollowUpRemarks] = useState('')
  const [followUpExecutiveName, setFollowUpExecutiveName] = useState('')

  useEffect(() => {
    if (!open) return
    if (visit) {
      setIsWalkIn(Boolean(visit.isWalkIn))
      setParentName(visit.parentName || '')
      setStudentName(visit.studentName || '')
      setMobile(visit.mobile || '')
      setEmail(visit.email || '')
      setInterestedClass(visit.interestedClass || '')
      setVisitDate(visit.visitDate?.slice(0, 10) || '')
      setVisitTime(visit.visitTime || '10:00')
      setEndTime(visit.endTime || '')
      setPurpose(visit.purpose || 'campus_tour')
      setVisitStatus(visit.status || 'scheduled')
      setSelectedAdmissionId(visit.admissionId || '')
      setSelectedParentId(visit.parentId || '')
      setSelectedFamilyId(visit.familyId || '')
      setSelectedEnquiryId(visit.enquiryId || '')
      setAssignedCreId(visit.assignedCreId || '')
      setAssignedCreName(visit.assignedCreName || '')
      setAssignedStaffId(visit.assignedStaffId || '')
      setAssignedStaffName(visit.assignedStaffName || '')
      setMeetingLocation(visit.meetingLocation || 'Admissions Reception')
      setCampus(visit.campus || '')
      setVisitorCount(String(visit.visitorCount || 1))
      setAdditionalNotes(visit.additionalNotes || '')
      setCheckInTime(visit.checkInTime || '')
      setCheckOutTime(visit.checkOutTime || '')
      setFeedback(visit.feedback || '')
      setInterestLevel(visit.interestLevel || 'high')
      setQuestionsConcerns(visit.questionsConcerns || '')
      setNextFollowUpDate(visit.nextFollowUpDate?.slice(0, 10) || '')
      setFollowUpRemarks(visit.followUpRemarks || '')
      setFollowUpExecutiveName(visit.followUpExecutiveName || '')
    } else {
      const today = new Date().toISOString().slice(0, 10)
      setIsWalkIn(initialWalkIn)
      setParentName(prefill?.parentName || '')
      setStudentName(prefill?.studentName || '')
      setMobile(prefill?.mobile || '')
      setEmail(prefill?.email || '')
      setInterestedClass(prefill?.interestedClass || '')
      setVisitDate(today)
      setVisitTime('10:00')
      setEndTime('10:45')
      setPurpose('campus_tour')
      setVisitStatus(initialWalkIn ? 'completed' : 'scheduled')
      setSelectedAdmissionId(prefill?.admissionId || '')
      setSelectedParentId(prefill?.parentId || '')
      setSelectedFamilyId(prefill?.familyId || '')
      setSelectedEnquiryId(prefill?.enquiryId || '')
      setAssignedCreId(prefill?.assignedCreId || '')
      setAssignedCreName(prefill?.assignedCreName || '')
      setAssignedStaffId('')
      setAssignedStaffName('')
      setMeetingLocation('Admissions Reception')
      setCampus(prefill?.campus || '')
      setVisitorCount('2')
      setAdditionalNotes('')
      setCheckInTime(initialWalkIn ? '10:00' : '')
      setCheckOutTime(initialWalkIn ? '10:45' : '')
      setFeedback('')
      setInterestLevel('high')
      setQuestionsConcerns('')
      setNextFollowUpDate('')
      setFollowUpRemarks('')
      setFollowUpExecutiveName(prefill?.assignedCreName || '')
    }
  }, [open, visit, prefill, initialWalkIn])

  const handleSubmit = (e: React.FormEvent, markCompleted = false) => {
    e.preventDefault()
    if (!parentName.trim() || !visitDate || !visitTime) return

    const completedMode = markCompleted || isWalkIn
    const includeFeedbackFields = completedMode || Boolean(visit)
    const nextStatus: VisitStatus = markCompleted
      ? 'completed'
      : isWalkIn && !visit
        ? 'completed'
        : visit
          ? visitStatus
          : 'scheduled'

    const payload = {
      parentId: visit?.parentId || prefill?.parentId || selectedParentId || undefined,
      familyId: visit?.familyId || prefill?.familyId || selectedFamilyId || undefined,
      admissionId: visit?.admissionId || prefill?.admissionId || selectedAdmissionId || undefined,
      enquiryId: visit?.enquiryId || prefill?.enquiryId || selectedEnquiryId || undefined,
      applicationNumber: visit?.applicationNumber || prefill?.applicationNumber,
      parentName: parentName.trim(),
      studentName: studentName.trim() || undefined,
      mobile: mobile.trim() || undefined,
      email: email.trim() || undefined,
      interestedClass: interestedClass.trim() || undefined,
      visitDate,
      visitTime,
      endTime: endTime.trim() || undefined,
      purpose,
      isWalkIn: visit ? visit.isWalkIn : isWalkIn,
      assignedCreId: assignedCreId || undefined,
      assignedCreName: assignedCreName || undefined,
      assignedStaffId: assignedStaffId || undefined,
      assignedStaffName: assignedStaffName || undefined,
      meetingLocation: meetingLocation.trim() || undefined,
      campus: campus.trim() || undefined,
      visitorCount: Math.max(1, Number(visitorCount) || 1),
      status: nextStatus,
      additionalNotes: additionalNotes.trim() || undefined,
      ...(includeFeedbackFields
        ? {
            checkInTime: checkInTime.trim() || (nextStatus === 'completed' || nextStatus === 'checked_in' ? visitTime : undefined),
            checkOutTime: checkOutTime.trim() || (nextStatus === 'completed' ? endTime || undefined : undefined),
            feedback: feedback.trim() || undefined,
            interestLevel,
            questionsConcerns: questionsConcerns.trim() || undefined,
            nextFollowUpDate: nextFollowUpDate || undefined,
            followUpRemarks: followUpRemarks.trim() || undefined,
            followUpExecutiveName: followUpExecutiveName.trim() || assignedCreName || undefined,
          }
        : {}),
    }

    if (visit) {
      update.mutate(
        { id: visit.id, data: payload },
        {
          onSuccess: () => {
            onSaved?.()
            onOpenChange(false)
          },
        },
      )
    } else {
      create.mutate(payload, {
        onSuccess: () => {
          onSaved?.()
          onOpenChange(false)
        },
      })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader icon={<Calendar className="h-5 w-5" />}>
          <DialogTitle>
            {visit ? 'Update Parent Visit' : isWalkIn ? 'Record Walk-In / Completed Visit' : 'Schedule Individual Parent Visit'}
          </DialogTitle>
          <DialogDescription>
            Schedule an individual campus visit or record an immediate walk-in meeting. Staff conflicts are checked automatically.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-4 py-1">
          {!visit && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D5E6F2] bg-[#F5FAFD] p-2.5">
              <Button
                type="button"
                size="sm"
                variant={!isWalkIn ? 'default' : 'ghost'}
                onClick={() => setIsWalkIn(false)}
              >
                <Calendar className="h-3.5 w-3.5 mr-1.5" />
                Scheduled Appointment
              </Button>
              <Button
                type="button"
                size="sm"
                variant={isWalkIn ? 'default' : 'ghost'}
                onClick={() => setIsWalkIn(true)}
              >
                <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                Walk-In / Record Completed Visit
              </Button>
              {(prefill?.enquiryId || prefill?.applicationNumber || prefill?.familyId) && (
                <Badge variant="outline" className="ml-auto text-[11px] font-mono bg-white">
                  {prefill.enquiryId || prefill.applicationNumber || prefill.familyId}
                </Badge>
              )}
            </div>
          )}

          {!visit && !prefill?.admissionId && !prefill?.parentId && eligibleParticipants.length > 0 && (
            <Select
              value={selectedAdmissionId || selectedParentId || '__manual__'}
              onValueChange={(val) => {
                if (val === '__manual__') {
                  setSelectedAdmissionId('')
                  setSelectedParentId('')
                  setSelectedFamilyId('')
                  setSelectedEnquiryId('')
                  return
                }
                const picked = eligibleParticipants.find((p) => p.participantId === val)
                if (!picked) return
                setSelectedAdmissionId(picked.admissionId || '')
                setSelectedParentId(picked.parentId || '')
                setSelectedFamilyId(picked.familyId || '')
                setSelectedEnquiryId(picked.enquiryId || '')
                setParentName(picked.parentName || '')
                if (picked.applicantName) setStudentName(picked.applicantName)
                if (picked.mobile) setMobile(picked.mobile)
                if (picked.email) setEmail(picked.email)
                if (picked.applyingForClass) setInterestedClass(picked.applyingForClass)
              }}
            >
              <SelectTrigger label="Quick-Fill from Admission Pipeline or Parent Registry (optional)">
                <SelectValue placeholder="Enter manually or choose an existing parent/applicant" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__manual__">Manual entry</SelectItem>
                {eligibleParticipants.slice(0, 60).map((p) => (
                  <SelectItem key={p.participantId} value={p.participantId}>
                    {p.parentName}{p.applicantName ? ` — ${p.applicantName}` : ''}{p.applyingForClass ? ` (${p.applyingForClass})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Parent / Visitor Name"
              value={parentName}
              onChange={(e) => setParentName(e.target.value)}
              required
            />
            <Input
              label="Student / Child Name"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="Optional"
            />
            <Input
              label="Mobile Number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
            />
            <Input
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Select value={purpose} onValueChange={(v) => setPurpose(v as VisitPurpose)}>
                <SelectTrigger label="Visit Purpose">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VISIT_PURPOSE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              {classes.length > 0 ? (
                <Select
                  value={interestedClass || '__none__'}
                  onValueChange={(v) => setInterestedClass(v === '__none__' ? '' : v)}
                >
                  <SelectTrigger label="Interested Class">
                    <SelectValue placeholder="Select class" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Not specified</SelectItem>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.gradeLabel}>
                        {c.gradeLabel}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  label="Interested Class"
                  value={interestedClass}
                  onChange={(e) => setInterestedClass(e.target.value)}
                />
              )}
            </div>
            <Input
              label="Number of Visitors"
              type="number"
              min={1}
              max={20}
              value={visitorCount}
              onChange={(e) => setVisitorCount(e.target.value)}
              leftIcon={<Users className="h-4 w-4" />}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Visit Date"
              type="date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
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
              leftIcon={<Clock className="h-4 w-4" />}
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
                const picked = staffList.find((s) => s.id === val)
                setAssignedCreId(val)
                setAssignedCreName(picked?.name || '')
              }}
            >
              <SelectTrigger label="Assigned CRE">
                <SelectValue placeholder="Select CRE" />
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
              value={assignedStaffId || '__none__'}
              onValueChange={(val) => {
                if (val === '__none__') {
                  setAssignedStaffId('')
                  setAssignedStaffName('')
                  return
                }
                const picked = staffList.find((s) => s.id === val)
                setAssignedStaffId(val)
                setAssignedStaffName(picked?.name || '')
              }}
            >
              <SelectTrigger label="Meeting With / Tour Guide">
                <SelectValue placeholder="Select staff member" />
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
              label="Meeting Location"
              value={meetingLocation}
              onChange={(e) => setMeetingLocation(e.target.value)}
              leftIcon={<MapPin className="h-4 w-4" />}
            />
            <Input
              label="Campus"
              value={campus}
              onChange={(e) => setCampus(e.target.value)}
              placeholder="e.g. Main Campus"
            />
          </div>

          <Textarea
            label="Visit Notes / Agenda"
            rows={2}
            value={additionalNotes}
            onChange={(e) => setAdditionalNotes(e.target.value)}
            placeholder="Private staff notes or agenda for this visit..."
          />

          {(isWalkIn || Boolean(visit)) && (
            <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800 flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4" />
                  Visit Status, Check-in &amp; CRE Follow-up Details
                </p>
                {visit && (
                  <Select value={visitStatus} onValueChange={(v) => setVisitStatus(v as VisitStatus)}>
                    <SelectTrigger className="w-44 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="scheduled">Scheduled</SelectItem>
                      <SelectItem value="confirmed">Confirmed</SelectItem>
                      <SelectItem value="checked_in">Checked In</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="no_show">No Show</SelectItem>
                      <SelectItem value="rescheduled">Rescheduled</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Check-in Time"
                  type="time"
                  value={checkInTime}
                  onChange={(e) => setCheckInTime(e.target.value)}
                />
                <Input
                  label="Check-out Time"
                  type="time"
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                />
                <Select
                  value={interestLevel}
                  onValueChange={(v) => setInterestLevel(v as 'high' | 'medium' | 'low')}
                >
                  <SelectTrigger label="Interest Level">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Textarea
                label="Parent Feedback"
                rows={2}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Next Follow-up Date"
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                />
                <Input
                  label="Follow-up Executive"
                  value={followUpExecutiveName}
                  onChange={(e) => setFollowUpExecutiveName(e.target.value)}
                />
              </div>
              <Input
                label="Follow-up Remarks"
                value={followUpRemarks}
                onChange={(e) => setFollowUpRemarks(e.target.value)}
              />
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            {!isWalkIn && !visit && (
              <Button
                type="button"
                variant="secondary"
                disabled={create.isPending}
                onClick={(e) => handleSubmit(e, true)}
              >
                <CheckCircle2 className="h-4 w-4 mr-1.5" />
                Record Completed Visit
              </Button>
            )}
            <Button type="submit" isLoading={create.isPending || update.isPending}>
              {visit ? 'Update Visit' : isWalkIn ? 'Record Completed Visit' : 'Schedule Visit'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
