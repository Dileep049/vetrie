import { useEffect, useState } from 'react'
import { AlertTriangle, CalendarCheck, Clock, ShieldCheck } from 'lucide-react'
import type { Admission } from '../types/admission'
import {
  schoolService,
  type TestPrerequisitesResult,
} from '../services/schoolService'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@/components/ui'
import toast from 'react-hot-toast'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  admission: Admission | null
  mode?: 'schedule' | 'reschedule'
  onScheduled: (updated: Admission) => void
  onScheduleInterviewFallback?: () => void
}

const DEFAULT_TEST_SUBJECTS = ['English', 'Mathematics', 'Science', 'General Knowledge']

export function ScheduleAdmissionTestDialog({
  open,
  onOpenChange,
  admission,
  mode = 'schedule',
  onScheduled,
  onScheduleInterviewFallback,
}: Props) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [prereq, setPrereq] = useState<TestPrerequisitesResult | null>(null)
  const [subjectOptions, setSubjectOptions] = useState<string[]>(DEFAULT_TEST_SUBJECTS)

  const [testName, setTestName] = useState('Admission Assessment')
  const [testType, setTestType] = useState('written')
  const [testDate, setTestDate] = useState('')
  const [startTime, setStartTime] = useState('10:00')
  const [endTime, setEndTime] = useState('11:30')
  const [testMode, setTestMode] = useState<'offline' | 'online'>('offline')
  const [testCenter, setTestCenter] = useState('Room 101')
  const [meetingLink, setMeetingLink] = useState('')
  const [evaluatorId, setEvaluatorId] = useState('')
  const [evaluatorName, setEvaluatorName] = useState('')
  const [maximumMarks, setMaximumMarks] = useState('100')
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(['English', 'Mathematics'])
  const [instructions, setInstructions] = useState('')
  const [remarks, setRemarks] = useState('')
  const [rescheduleReason, setRescheduleReason] = useState('')

  useEffect(() => {
    if (!open || !admission) return
    setLoading(true)
    const t = admission.test
    setTestName(t?.testName || 'Admission Assessment')
    setTestType(t?.testType || 'written')
    setTestDate(t?.testDate ? String(t.testDate).slice(0, 10) : '')
    setStartTime(t?.startTime || '10:00')
    setEndTime(t?.endTime || '11:30')
    setTestMode((t?.testMode as 'offline' | 'online') || 'offline')
    setTestCenter(t?.testCenter || 'Room 101')
    setMeetingLink(t?.meetingLink || '')
    setEvaluatorId(t?.evaluatorId || '')
    setEvaluatorName(t?.evaluatorName || t?.invigilatorName || '')
    setMaximumMarks(t?.maximumMarks ? String(t.maximumMarks) : '100')
    setSelectedSubjects(
      t?.examSubjects?.length
        ? t.examSubjects.map((s) => s.name)
        : ['English', 'Mathematics'],
    )
    setInstructions(t?.instructions || '')
    setRemarks(t?.remarks || '')
    setRescheduleReason('')

    Promise.all([
      schoolService.getTestPrerequisites(admission.id),
      schoolService
        .getAcademicMappingSubjects({
          className: admission.applyingForClass,
          academicYear: admission.preferredAcademicYear,
        })
        .catch(() => null),
    ])
      .then(([pre, subRes]) => {
        setPrereq(pre)
        if (!t?.evaluatorId && pre.evaluators.length > 0) {
          setEvaluatorId(pre.evaluators[0].id)
          setEvaluatorName(pre.evaluators[0].name)
        }
        const names = (subRes?.subjects ?? [])
          .map((s) => s.name)
          .filter(Boolean)
        if (names.length > 0) {
          setSubjectOptions(Array.from(new Set([...names, ...DEFAULT_TEST_SUBJECTS])))
          if (!t?.examSubjects?.length) {
            setSelectedSubjects(names.slice(0, 3))
          }
        }
      })
      .catch((err: Error) => toast.error(err.message))
      .finally(() => setLoading(false))
  }, [open, admission])

  if (!admission) return null

  const applicantName = `${admission.applicantFirstName} ${admission.applicantLastName}`.trim()

  function toggleSubject(name: string) {
    setSelectedSubjects((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name],
    )
  }

  function buildPayload(isDraft: boolean) {
    const marksTotal = Number(maximumMarks) || 100
    const perSubject =
      selectedSubjects.length > 0 ? Math.round(marksTotal / selectedSubjects.length) : 25
    return {
      isDraft,
      testName: testName.trim() || 'Admission Assessment',
      testType,
      testDate,
      startTime,
      endTime,
      testMode,
      testCenter: testMode === 'offline' ? testCenter.trim() : undefined,
      meetingLink: testMode === 'online' ? meetingLink.trim() : undefined,
      evaluatorId: evaluatorId || undefined,
      evaluatorName: evaluatorName.trim(),
      maximumMarks: marksTotal,
      instructions: instructions.trim() || undefined,
      remarks: remarks.trim() || undefined,
      rescheduleReason: mode === 'reschedule' ? rescheduleReason.trim() || undefined : undefined,
      examSubjects: selectedSubjects.map((name) => ({
        name,
        maxMarks: perSubject,
      })),
    }
  }

  async function handleSubmit(isDraft: boolean) {
    if (!admission) return
    if (!isDraft) {
      if (!testDate) return toast.error('Test Date is required')
      if (!startTime || !endTime) return toast.error('Start Time and End Time are required')
      if (endTime <= startTime) return toast.error('End Time must be later than Start Time')
      if (testMode === 'offline' && !testCenter.trim()) {
        return toast.error('Examination Venue / Room is required')
      }
      if (testMode === 'online' && !meetingLink.trim()) {
        return toast.error('Online Test Link is required')
      }
      if (selectedSubjects.length === 0) {
        return toast.error('Select at least one Test Subject')
      }
      if (!evaluatorName.trim()) {
        return toast.error('Assign an Evaluator')
      }
    }

    setSaving(true)
    try {
      const payload = buildPayload(isDraft)
      const res =
        mode === 'reschedule' && !isDraft
          ? await schoolService.rescheduleAdmissionTest(admission.id, payload)
          : await schoolService.scheduleAdmissionTest(admission.id, payload)

      toast.success(
        isDraft
          ? 'Test schedule draft saved'
          : mode === 'reschedule'
            ? 'Admission test rescheduled'
            : 'Admission test scheduled (Status: Test Scheduled)',
      )
      onScheduled(res.admission)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to schedule admission test')
    } finally {
      setSaving(false)
    }
  }

  const blocked = mode === 'schedule' && prereq && !prereq.canSchedule

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarCheck className="h-5 w-5 text-[#008C95]" />
            {mode === 'reschedule' ? 'Reschedule Admission Test' : 'Schedule Admission Test'}
          </DialogTitle>
          <DialogDescription>
            Schedule examination details, subjects, venue, and evaluator for the applicant.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-xl border border-[#CBE0EE] bg-[#EDF6FA]/60 p-3 text-xs">
          <div>
            <p className="text-[#52677D]">Applicant</p>
            <p className="font-semibold text-[#082B4C]">{applicantName}</p>
          </div>
          <div>
            <p className="text-[#52677D]">Application No</p>
            <p className="font-semibold text-[#082B4C]">{admission.applicationNumber || '—'}</p>
          </div>
          <div>
            <p className="text-[#52677D]">Applied Grade</p>
            <p className="font-semibold text-[#082B4C]">{admission.applyingForClass}</p>
          </div>
          <div>
            <p className="text-[#52677D]">Academic Year</p>
            <p className="font-semibold text-[#082B4C]">{admission.preferredAcademicYear || '—'}</p>
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-sm text-[#52677D]">Checking test prerequisites...</div>
        ) : blocked ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2.5">
              <div className="flex items-center gap-2 font-semibold text-amber-900 text-sm">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                {prereq?.isExemptGrade
                  ? 'No Admission Test Required for This Grade'
                  : 'Complete the following requirements before scheduling the test.'}
              </div>
              <ul className="space-y-1.5 text-sm text-amber-900">
                {prereq?.blockers.map((b) => (
                  <li key={b.code} className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                    <span>{b.label}</span>
                  </li>
                ))}
              </ul>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              {prereq?.isExemptGrade && onScheduleInterviewFallback && (
                <Button
                  onClick={() => {
                    onOpenChange(false)
                    onScheduleInterviewFallback()
                  }}
                >
                  Schedule Interview Instead
                </Button>
              )}
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Test Name *</Label>
                <Input value={testName} onChange={(e) => setTestName(e.target.value)} />
              </div>
              <div>
                <Label>Test Type *</Label>
                <Select value={testType} onValueChange={setTestType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="written">Written Assessment</SelectItem>
                    <SelectItem value="oral">Oral Interaction</SelectItem>
                    <SelectItem value="practical">Practical / Skill Check</SelectItem>
                    <SelectItem value="online">Online CBT</SelectItem>
                    <SelectItem value="mixed">Mixed (Written + Oral)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Test Date *</Label>
                <Input type="date" value={testDate} onChange={(e) => setTestDate(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Start Time *</Label>
                  <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </div>
                <div>
                  <Label>End Time *</Label>
                  <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                </div>
              </div>
              <div>
                <Label>Test Mode *</Label>
                <Select
                  value={testMode}
                  onValueChange={(v) => setTestMode(v as 'offline' | 'online')}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="offline">Offline (Campus)</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                {testMode === 'offline' ? (
                  <>
                    <Label>Examination Venue / Room *</Label>
                    <Input
                      value={testCenter}
                      onChange={(e) => setTestCenter(e.target.value)}
                      placeholder="e.g., Block A - Hall 2"
                    />
                  </>
                ) : (
                  <>
                    <Label>Online Test Link *</Label>
                    <Input
                      value={meetingLink}
                      onChange={(e) => setMeetingLink(e.target.value)}
                      placeholder="https://..."
                    />
                  </>
                )}
              </div>
              <div>
                <Label>Assigned Evaluator *</Label>
                {prereq?.evaluators.length ? (
                  <Select
                    value={evaluatorId || undefined}
                    onValueChange={(id) => {
                      setEvaluatorId(id)
                      const match = prereq.evaluators.find((e) => e.id === id)
                      if (match) setEvaluatorName(match.name)
                    }}
                  >
                    <SelectTrigger><SelectValue placeholder="Select evaluator" /></SelectTrigger>
                    <SelectContent>
                      {prereq.evaluators.map((ev) => (
                        <SelectItem key={ev.id} value={ev.id}>
                          {ev.name} ({ev.designation || ev.department || 'Staff'})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    value={evaluatorName}
                    onChange={(e) => setEvaluatorName(e.target.value)}
                    placeholder="Evaluator name"
                  />
                )}
              </div>
              <div>
                <Label>Maximum Marks *</Label>
                <Input
                  type="number"
                  min="1"
                  value={maximumMarks}
                  onChange={(e) => setMaximumMarks(e.target.value)}
                />
              </div>
            </div>

            <div className="rounded-xl border p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wide text-[#52677D]">
                  Test Subjects *
                </Label>
                <Badge className="bg-sky-50 text-[#082B4C] border border-sky-200 text-[10px]">
                  {selectedSubjects.length} selected
                </Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {subjectOptions.map((subject) => (
                  <label
                    key={subject}
                    className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer hover:bg-[#EDF6FA]/60"
                  >
                    <Checkbox
                      checked={selectedSubjects.includes(subject)}
                      onCheckedChange={() => toggleSubject(subject)}
                    />
                    <span className="font-medium text-[#082B4C]">{subject}</span>
                  </label>
                ))}
              </div>
            </div>

            {mode === 'reschedule' && (
              <div>
                <Label>Reschedule Reason</Label>
                <Input
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  placeholder="Reason for changing test schedule..."
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Instructions for Applicant</Label>
                <Textarea
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Bring hall ticket, stationery, and photo ID..."
                />
              </div>
              <div>
                <Label>Remarks</Label>
                <Textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Internal scheduling notes..."
                />
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              {mode === 'schedule' && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => void handleSubmit(true)}
                >
                  Save Draft
                </Button>
              )}
              <Button
                type="button"
                disabled={saving}
                onClick={() => void handleSubmit(false)}
                className="gap-1.5"
              >
                <ShieldCheck className="h-4 w-4" />
                {saving
                  ? 'Scheduling...'
                  : mode === 'reschedule'
                    ? 'Confirm Reschedule'
                    : 'Confirm & Schedule'}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
