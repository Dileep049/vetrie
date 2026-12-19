import { useEffect, useState } from 'react'
import type {
  Admission,
  ContactMethod,
  ContactResponse,
  CounsellingMethod,
  StageAction,
  TestExamSubject,
  VerificationStatus,
} from '../types/admission'
import { DEFAULT_TEST_SUBJECTS } from '../types/admission'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Checkbox,
} from '@/components/ui'

const ACTION_TITLES: Record<StageAction, string> = {
  contact: 'Log Contact Attempt',
  mark_interested: 'Mark as Interested',
  approve_enquiry: 'Take Ownership',
  reject: 'Reject / Not Interested',
  start_counselling: 'Record Counselling Session',
  schedule_campus_visit: 'Campus Visit',
  record_registration_fee: 'Record Registration Fee',
  confirm_registration_fee: 'Confirm Registration Fee',
  send_application_link: 'Email Application Link',
  issue_application: 'Issue Application Form',
  submit_application: 'Record Application Submission',
  verify_data: 'Verify Documents & Data',
  schedule_test: 'Schedule Admission Test',
  record_test_scores: 'Record Entrance Test Scores',
  schedule_interview: 'Schedule Interview',
  record_interview: 'Record Interview Assessment',
  prepare_merit: 'Prepare Merit Evaluation',
  send_offer: 'Send Admission Offer',
  waitlist: 'Waitlist Candidate',
  mark_fee_pending: 'Record Fee Invoice',
  confirm_fee: 'Confirm Fee & Enroll',
  enroll: 'Confirm Enrollment',
  close: 'Close Application',
}

const CONTACT_METHODS: { value: ContactMethod; label: string }[] = [
  { value: 'phone', label: 'Phone Call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'in_person', label: 'In Person / Walk-in' },
  { value: 'sms', label: 'SMS' },
]

const CONTACT_RESPONSES: { value: ContactResponse; label: string }[] = [
  { value: 'interested', label: 'Interested' },
  { value: 'callback_requested', label: 'Callback Requested' },
  { value: 'follow_up_pending', label: 'Follow-up Pending' },
  { value: 'no_answer', label: 'No Answer' },
  { value: 'wrong_number', label: 'Wrong Number' },
  { value: 'not_interested', label: 'Not Interested' },
]

const COUNSELLING_METHODS: { value: CounsellingMethod; label: string }[] = [
  { value: 'in_person', label: 'In-person' },
  { value: 'virtual', label: 'Virtual' },
  { value: 'telephonic', label: 'Telephonic' },
  { value: 'group_orientation', label: 'Group Orientation' },
]

const COUNSELLING_TOPICS = [
  'Program details',
  'Curriculum structure',
  'Fee structure',
  'Scholarship opportunities',
  'Hostel / boarding',
  'Transport',
  'Admission timeline',
  'Placement / outcomes',
]

interface StageActionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  admission: Admission | null
  action: StageAction | null
  isLoading?: boolean
  defaultCreName?: string
  meritWeights?: {
    academicWeight: number
    testWeight: number
    interviewWeight: number
    extracurricularWeight: number
  }
  onConfirm: (patch: Partial<Admission>) => void
}

export function StageActionDialog({
  open, onOpenChange, admission, action, isLoading, defaultCreName, meritWeights, onConfirm,
}: StageActionDialogProps) {
  const [creAssigned, setCreAssigned] = useState('')
  const [counsellorAssigned, setCounsellorAssigned] = useState('')

  // Contact
  const [contactedAt, setContactedAt] = useState(today())
  const [contactMethod, setContactMethod] = useState<ContactMethod>('phone')
  const [contactResponse, setContactResponse] = useState<ContactResponse>('interested')
  const [contactNotes, setContactNotes] = useState('')
  const [nextFollowUpDate, setNextFollowUpDate] = useState('')

  // Counselling
  const [counsellingMethod, setCounsellingMethod] = useState<CounsellingMethod>('telephonic')
  const [counselledAt, setCounselledAt] = useState(today())
  const [topics, setTopics] = useState<string[]>(['Program details', 'Fee structure'])
  const [feeStructureShared, setFeeStructureShared] = useState(true)
  const [brochureShared, setBrochureShared] = useState(false)
  const [scholarshipDiscussed, setScholarshipDiscussed] = useState(false)
  const [hostelDiscussed, setHostelDiscussed] = useState(false)
  const [transportDiscussed, setTransportDiscussed] = useState(false)
  const [timelineClarified, setTimelineClarified] = useState(true)
  const [parentIntent, setParentIntent] = useState<'ready' | 'considering' | 'not_ready'>('considering')
  const [counsellingNotes, setCounsellingNotes] = useState('')

  // Campus visit
  const [campusVisitDate, setCampusVisitDate] = useState('')
  const [campusVisitTime, setCampusVisitTime] = useState('10:00')
  const [campusVisitType, setCampusVisitType] = useState<'group' | 'individual'>('individual')
  const [campusVisitAttendees, setCampusVisitAttendees] = useState('')
  const [campusVisitNotes, setCampusVisitNotes] = useState('')
  const [campusVisitCompleted, setCampusVisitCompleted] = useState(false)

  // Registration fee
  const [registrationFeeAmount, setRegistrationFeeAmount] = useState('5000')
  const [registrationFeeDate, setRegistrationFeeDate] = useState(today())
  const [registrationFeeMode, setRegistrationFeeMode] = useState('upi')
  const [registrationFeeReference, setRegistrationFeeReference] = useState('')

  // Application
  const [applicationIssuedVia, setApplicationIssuedVia] = useState<'email' | 'whatsapp' | 'print' | 'link'>('email')
  const [applicationDeadline, setApplicationDeadline] = useState('')
  const [docPhoto, setDocPhoto] = useState(false)
  const [docAcademic, setDocAcademic] = useState(false)
  const [docTc, setDocTc] = useState(false)
  const [docId, setDocId] = useState(false)
  const [docAddress, setDocAddress] = useState(false)
  const [docBirth, setDocBirth] = useState(false)
  const [applicationAcknowledged, setApplicationAcknowledged] = useState(true)
  const [applicationBloodGroup, setApplicationBloodGroup] = useState('')
  const [applicationNationality, setApplicationNationality] = useState('')
  const [applicationMotherTongue, setApplicationMotherTongue] = useState('')
  const [applicationAadhaarNumber, setApplicationAadhaarNumber] = useState('')
  const [applicationFormErrors, setApplicationFormErrors] = useState<string[]>([])

  // Verification
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('verified')
  const [marksheetsVerified, setMarksheetsVerified] = useState(true)
  const [identityVerified, setIdentityVerified] = useState(true)
  const [eligibilityVerified, setEligibilityVerified] = useState(true)
  const [documentsComplete, setDocumentsComplete] = useState(true)
  const [academicSubjectsEntered, setAcademicSubjectsEntered] = useState('')
  const [discrepancies, setDiscrepancies] = useState('')
  const [meetsAge, setMeetsAge] = useState(true)
  const [meetsMarks, setMeetsMarks] = useState(true)

  // Test
  const [testDate, setTestDate] = useState('')
  const [testTime, setTestTime] = useState('10:00')
  const [testMode, setTestMode] = useState<'online' | 'offline' | 'hybrid'>('offline')
  const [testCenter, setTestCenter] = useState('')
  const [hallTicketNumber, setHallTicketNumber] = useState('')
  const [invigilatorName, setInvigilatorName] = useState('')
  const [selectedTestSubjects, setSelectedTestSubjects] = useState<string[]>(['Mathematics', 'English'])
  const [customTestSubjects, setCustomTestSubjects] = useState<string[]>([])
  const [customSubjectInput, setCustomSubjectInput] = useState('')
  const [subjectMaxMarksMap, setSubjectMaxMarksMap] = useState<Record<string, string>>({
    Mathematics: '100',
    English: '100',
  })
  const [subjectScores, setSubjectScores] = useState<Record<string, string>>({})
  const [testAttendance, setTestAttendance] = useState<'present' | 'absent'>('present')

  // Interview
  const [interviewDate, setInterviewDate] = useState('')
  const [interviewTime, setInterviewTime] = useState('11:00')
  const [interviewPanel, setInterviewPanel] = useState('')
  const [interviewerEmail, setInterviewerEmail] = useState('')
  const [interviewMode, setInterviewMode] = useState<'online' | 'offline'>('offline')
  const [venueOrLink, setVenueOrLink] = useState('')
  const [comm, setComm] = useState('7')
  const [subj, setSubj] = useState('7')
  const [conf, setConf] = useState('7')
  const [anal, setAnal] = useState('7')
  const [att, setAtt] = useState('7')
  const [career, setCareer] = useState('7')
  const [coco, setCoco] = useState('7')
  const [parentInt, setParentInt] = useState('7')
  const [overall, setOverall] = useState('14')
  const [panelRemarks, setPanelRemarks] = useState('')
  const [meetingNotes, setMeetingNotes] = useState('')
  const [strengths, setStrengths] = useState('')
  const [areasForImprovement, setAreasForImprovement] = useState('')
  const [scholarshipRec, setScholarshipRec] = useState(false)
  const [recommendation, setRecommendation] = useState<'selected' | 'waitlisted' | 'rejected' | 'reinterview'>('selected')

  // Merit / offer / fee / enroll
  const [academicScore, setAcademicScore] = useState('75')
  const [extraScore, setExtraScore] = useState('70')
  const [offerApprovedBy, setOfferApprovedBy] = useState('')
  const [offerSentVia, setOfferSentVia] = useState<'email' | 'whatsapp' | 'print'>('email')
  const [offerLetterNotes, setOfferLetterNotes] = useState('')
  const [feeAmount, setFeeAmount] = useState('25000')
  const [feePaidDate, setFeePaidDate] = useState(today())
  const [feePaymentMode, setFeePaymentMode] = useState('upi')
  const [feePaymentReference, setFeePaymentReference] = useState('')
  const [allocatedClass, setAllocatedClass] = useState('')
  const [allocatedSection, setAllocatedSection] = useState('A')
  const [allocatedBatch, setAllocatedBatch] = useState('')
  const [enrollmentDate, setEnrollmentDate] = useState(today())
  const [remarks, setRemarks] = useState('')

  useEffect(() => {
    if (!admission || !open) return
    setCreAssigned(admission.creAssigned || defaultCreName || '')
    setCounsellorAssigned(admission.counsellorAssigned || defaultCreName || '')
    setAllocatedClass(admission.applyingForClass || admission.allocatedClass || '1')
    setAcademicScore(String(admission.academicHistory?.percentageCgpa?.replace('%', '') || '75'))
    setFeeAmount(String(admission.feeAmount ?? 25000))
    setRemarks(admission.remarks ?? '')
    setContactNotes('')
    setCounsellingNotes(admission.counselling?.notes ?? '')
    setCampusVisitAttendees(admission.campusVisitAttendees ?? '')
    setApplicationBloodGroup(admission.bloodGroup ?? '')
    setApplicationNationality(admission.nationality ?? '')
    setApplicationMotherTongue(admission.motherTongue ?? '')
    setApplicationAadhaarNumber(admission.aadhaarNumber ?? '')
    setApplicationFormErrors([])
    setAcademicSubjectsEntered(admission.verification?.academicSubjectsEntered ?? '')
    setTopics(admission.counselling?.topicsDiscussed ?? ['Program details', 'Fee structure'])
    setInterviewerEmail(admission.interview?.interviewerEmail ?? '')
    setMeetingNotes(admission.interview?.meetingNotes ?? '')
    setInterviewPanel(admission.interview?.interviewPanel ?? '')
    setOfferApprovedBy(admission.offerApprovedBy ?? '')

    const scheduledSubjects = admission.test?.examSubjects ?? []
    if (scheduledSubjects.length > 0) {
      const defaults = scheduledSubjects
        .filter((s) => !s.isCustom && DEFAULT_TEST_SUBJECTS.includes(s.name as typeof DEFAULT_TEST_SUBJECTS[number]))
        .map((s) => s.name)
      const customs = scheduledSubjects.filter((s) => s.isCustom).map((s) => s.name)
      setSelectedTestSubjects(defaults.length > 0 ? defaults : ['Mathematics', 'English'])
      setCustomTestSubjects(customs)
      const maxMap: Record<string, string> = {}
      scheduledSubjects.forEach((s) => {
        maxMap[s.name] = String(s.maxMarks ?? 100)
      })
      setSubjectMaxMarksMap(maxMap)
      const scores: Record<string, string> = {}
      scheduledSubjects.forEach((s) => {
        if (s.score != null) scores[s.name] = String(s.score)
      })
      setSubjectScores(scores)
    } else {
      setSelectedTestSubjects(['Mathematics', 'English'])
      setCustomTestSubjects([])
      setCustomSubjectInput('')
      setSubjectMaxMarksMap({ Mathematics: '100', English: '100' })
      setSubjectScores({})
    }
  }, [admission, open, action, defaultCreName])

  if (!action || !admission) return null

  const toggleTopic = (topic: string) => {
    setTopics((prev) => (prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]))
  }

  const toggleTestSubject = (subject: string) => {
    if (selectedTestSubjects.includes(subject)) {
      setSelectedTestSubjects((prev) => prev.filter((s) => s !== subject))
      setSubjectMaxMarksMap((prev) => {
        const next = { ...prev }
        delete next[subject]
        return next
      })
      return
    }
    setSelectedTestSubjects((prev) => [...prev, subject])
    setSubjectMaxMarksMap((prev) => ({ ...prev, [subject]: prev[subject] ?? '100' }))
  }

  const updateSubjectMaxMarks = (subject: string, value: string) => {
    if (value === '') {
      setSubjectMaxMarksMap((prev) => ({ ...prev, [subject]: '' }))
      return
    }
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return
    setSubjectMaxMarksMap((prev) => ({ ...prev, [subject]: String(Math.max(1, Math.floor(parsed))) }))
    const currentScore = Number(subjectScores[subject])
    if (Number.isFinite(currentScore) && currentScore > parsed) {
      setSubjectScores((prev) => ({ ...prev, [subject]: String(Math.max(0, Math.floor(parsed))) }))
    }
  }

  const updateSubjectScore = (subject: string, maxMarks: number, value: string) => {
    if (value === '') {
      setSubjectScores((prev) => ({ ...prev, [subject]: '' }))
      return
    }
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return
    const clamped = Math.max(0, Math.min(parsed, maxMarks))
    setSubjectScores((prev) => ({ ...prev, [subject]: String(clamped) }))
  }

  const addCustomTestSubject = () => {
    const name = customSubjectInput.trim()
    if (!name) return
    const exists =
      selectedTestSubjects.includes(name) ||
      customTestSubjects.includes(name) ||
      DEFAULT_TEST_SUBJECTS.includes(name as typeof DEFAULT_TEST_SUBJECTS[number])
    if (exists) {
      setCustomSubjectInput('')
      return
    }
    setCustomTestSubjects((prev) => [...prev, name])
    setSubjectMaxMarksMap((prev) => ({ ...prev, [name]: '100' }))
    setCustomSubjectInput('')
  }

  const removeCustomTestSubject = (subject: string) => {
    setCustomTestSubjects((prev) => prev.filter((s) => s !== subject))
    setSubjectMaxMarksMap((prev) => {
      const next = { ...prev }
      delete next[subject]
      return next
    })
    setSubjectScores((prev) => {
      const next = { ...prev }
      delete next[subject]
      return next
    })
  }

  const selectedExamSubjectNames = () => [...selectedTestSubjects, ...customTestSubjects]

  const buildExamSubjects = (): TestExamSubject[] => {
    return selectedExamSubjectNames().map((name) => ({
      name,
      maxMarks: Number(subjectMaxMarksMap[name]) || 100,
      isCustom: customTestSubjects.includes(name),
    }))
  }

  const scheduledExamSubjects = (): TestExamSubject[] => {
    if (admission.test?.examSubjects && admission.test.examSubjects.length > 0) {
      return admission.test.examSubjects
    }
    return legacyExamSubjectsFromScores(admission)
  }

  const hasInvalidSubjectAllocations = () =>
    selectedExamSubjectNames().some((name) => {
      const max = Number(subjectMaxMarksMap[name])
      return !Number.isFinite(max) || max <= 0
    })

  const getScoreValidationErrors = (): string[] => {
    if (action !== 'record_test_scores' || testAttendance !== 'present') return []
    return scheduledExamSubjects().flatMap((subject) => {
      const max = subject.maxMarks ?? 100
      const raw = subjectScores[subject.name]
      if (raw === '' || raw == null) return [`${subject.name}: marks required`]
      const score = Number(raw)
      if (!Number.isFinite(score)) return [`${subject.name}: invalid marks`]
      if (score < 0) return [`${subject.name}: marks cannot be negative`]
      if (score > max) return [`${subject.name}: cannot exceed allocated ${max}`]
      return []
    })
  }

  const scoreValidationErrors = getScoreValidationErrors()

  const buildPatch = (): Partial<Admission> => {
    const now = new Date().toISOString()
    switch (action) {
      case 'contact': {
        const entry = {
          contactedAt: contactedAt ? new Date(contactedAt).toISOString() : now,
          method: contactMethod,
          contactedBy: defaultCreName || creAssigned,
          response: contactResponse,
          notes: contactNotes || undefined,
          nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate).toISOString() : undefined,
        }
        const nextStatus =
          contactResponse === 'not_interested'
            ? 'rejected' as const
            : contactResponse === 'interested'
              ? 'enquiry_interested' as const
              : 'enquiry_contacted' as const
        return {
          status: nextStatus,
          contactLog: [...(admission.contactLog ?? []), entry],
          lastContactedAt: entry.contactedAt,
          lastContactMethod: contactMethod,
          lastContactResponse: contactResponse,
          followUpDate: entry.nextFollowUpDate,
          remarks: contactNotes || remarks || undefined,
          creAssigned: admission.creAssigned || defaultCreName,
        }
      }
      case 'mark_interested':
        return {
          status: 'enquiry_interested',
          remarks: remarks || undefined,
          lastContactResponse: 'interested',
        }
      case 'approve_enquiry':
        return {
          status: 'enquiry_interested',
          creAssigned: creAssigned || defaultCreName || undefined,
          counsellorAssigned: counsellorAssigned || creAssigned || defaultCreName || undefined,
        }
      case 'reject':
        return {
          status: 'rejected',
          remarks: remarks || undefined,
          lastContactResponse: 'not_interested',
        }
      case 'start_counselling':
        return {
          status: 'counselling',
          counsellorAssigned: counsellorAssigned || defaultCreName || undefined,
          followUpDate: nextFollowUpDate ? new Date(nextFollowUpDate).toISOString() : undefined,
          counselling: {
            method: counsellingMethod,
            counselledAt: counselledAt ? new Date(counselledAt).toISOString() : now,
            counsellorAssigned: counsellorAssigned || defaultCreName,
            topicsDiscussed: topics,
            feeStructureShared,
            brochureShared,
            scholarshipDiscussed,
            hostelDiscussed,
            transportDiscussed,
            timelineClarified,
            parentIntent,
            notes: counsellingNotes || undefined,
          },
        }
      case 'schedule_campus_visit':
        return {
          status: 'campus_visit',
          campusVisitDate: campusVisitDate ? new Date(campusVisitDate).toISOString() : undefined,
          campusVisitTime,
          campusVisitType,
          campusVisitAttendees: campusVisitAttendees || undefined,
          campusVisitNotes: campusVisitNotes || undefined,
          campusVisitCompleted,
        }
      case 'record_registration_fee':
        return {
          status: 'registration',
          registrationFeeAmount: Number(registrationFeeAmount) || 0,
          registrationFeeDate: registrationFeeDate ? new Date(registrationFeeDate).toISOString() : now,
          registrationFeeMode,
          registrationFeeReference: registrationFeeReference || undefined,
          registrationFeeConfirmed: false,
        }
      case 'confirm_registration_fee': {
        const year = new Date().getFullYear()
        const numSuffix = String(Math.floor(Math.random() * 900) + 100)
        return {
          status: 'application_issued',
          registrationFeeConfirmed: true,
          registrationFeeConfirmedBy: defaultCreName || 'CRE',
          registrationFeeAmount: Number(registrationFeeAmount) || admission.registrationFeeAmount || 0,
          registrationFeeDate: registrationFeeDate ? new Date(registrationFeeDate).toISOString() : now,
          registrationFeeMode,
          registrationFeeReference: registrationFeeReference || undefined,
          applicationNumber: admission.applicationNumber || `APP-${year}-${numSuffix}`,
          applicationIssuedAt: now,
          applicationIssuedVia,
        }
      }
      case 'send_application_link':
        return {
          applicationIssuedVia: 'email',
          applicationLinkShared: true,
        }
      case 'issue_application': {
        const year = new Date().getFullYear()
        const numSuffix = String(Math.floor(Math.random() * 900) + 100)
        return {
          status: 'application_issued',
          applicationNumber: admission.applicationNumber || `APP-${year}-${numSuffix}`,
          applicationIssuedAt: now,
          applicationIssuedVia,
          applicationDeadline: applicationDeadline || undefined,
          applicationLinkShared: applicationIssuedVia === 'link' || applicationIssuedVia === 'email' || applicationIssuedVia === 'whatsapp',
        }
      }
      case 'submit_application':
        return {
          status: 'application_submitted',
          applicationSubmittedAt: now,
          applicationAcknowledged,
          bloodGroup: applicationBloodGroup.trim(),
          nationality: applicationNationality.trim(),
          motherTongue: applicationMotherTongue.trim(),
          aadhaarNumber: applicationAadhaarNumber.trim(),
          documentsReceived: {
            photograph: docPhoto,
            academicRecords: docAcademic,
            transferCertificate: docTc,
            identityProof: docId,
            addressProof: docAddress,
            birthCertificate: docBirth,
          },
        }
      case 'verify_data':
        return {
          status: verificationStatus === 'verified' ? 'verification' : 'application_submitted',
          verificationStatus,
          verifiedAt: verificationStatus === 'verified' ? now : undefined,
          verifiedBy: verificationStatus === 'verified' ? (defaultCreName || 'CRE') : undefined,
          verification: {
            status: verificationStatus,
            verifiedAt: now,
            verifiedBy: defaultCreName || 'CRE',
            marksheetsVerified,
            identityVerified,
            eligibilityVerified,
            documentsComplete,
            academicSubjectsEntered: academicSubjectsEntered || undefined,
            discrepancies: discrepancies || undefined,
          },
          eligibility: {
            meetsAcademicMarks: meetsMarks,
            meetsAgeCriteria: meetsAge,
            meetsSubjectRequirements: true,
            entranceEligible: verificationStatus === 'verified',
            languageProficiencyOk: true,
            result: verificationStatus === 'verified' && meetsAge && meetsMarks ? 'eligible' : 'rejected',
          },
          academicHistory: {
            ...admission.academicHistory,
            percentageCgpa: academicSubjectsEntered || admission.academicHistory?.percentageCgpa,
          },
        }
      case 'schedule_test': {
        const examSubjects = buildExamSubjects()
        return {
          status: 'test_scheduled',
          test: {
            ...admission.test,
            testId: admission.test?.testId || `TST-${Date.now().toString().slice(-6)}`,
            testDate: testDate || undefined,
            testTime,
            testMode,
            testCenter: testCenter || undefined,
            hallTicketNumber: hallTicketNumber || undefined,
            invigilatorName: invigilatorName || undefined,
            examSubjects,
          },
        }
      }
      case 'record_test_scores': {
        const subjects = scheduledExamSubjects()
        const maxMarksPerSubject = subjects[0]?.maxMarks ?? 100
        const examSubjects = subjects.map((subject) => {
          const max = subject.maxMarks ?? 100
          const rawScore = testAttendance === 'absent' ? 0 : num(subjectScores[subject.name] ?? '0')
          return {
            ...subject,
            score: testAttendance === 'absent' ? 0 : Math.min(Math.max(0, rawScore), max),
          }
        })
        const total = testAttendance === 'absent'
          ? 0
          : examSubjects.reduce((sum, s) => sum + (s.score ?? 0), 0)
        const maxTotal = examSubjects.reduce((sum, s) => sum + (s.maxMarks ?? maxMarksPerSubject), 0)
        const percentage = testAttendance === 'absent' || maxTotal === 0
          ? 0
          : Math.round((total / maxTotal) * 1000) / 10
        return {
          status: 'test_completed',
          test: {
            ...admission.test,
            examSubjects,
            totalScore: total,
            percentage,
            attendanceStatus: testAttendance,
            resultStatus: testAttendance === 'absent' ? 'absent' : percentage >= 40 ? 'pass' : 'fail',
            invigilatorName: invigilatorName || admission.test?.invigilatorName,
            hallTicketNumber: hallTicketNumber || admission.test?.hallTicketNumber,
          },
        }
      }
      case 'schedule_interview':
        return {
          status: 'interview_scheduled',
          interviewDate: interviewDate ? new Date(interviewDate).toISOString() : undefined,
          interview: {
            ...admission.interview,
            interviewId: admission.interview?.interviewId || `INT-${Date.now().toString().slice(-6)}`,
            interviewDate: interviewDate || undefined,
            interviewTime,
            interviewPanel: interviewPanel || undefined,
            interviewerEmail: interviewerEmail.trim() || undefined,
            interviewMode,
            venueOrLink: venueOrLink || undefined,
          },
        }
      case 'record_interview': {
        const marks = [comm, subj, conf, anal, att, career, coco, parentInt, overall].map(Number)
        const finalScore = marks.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)
        return {
          status: 'interview_completed',
          interview: {
            ...admission.interview,
            communicationSkills: num(comm),
            subjectKnowledge: num(subj),
            confidenceLevel: num(conf),
            analyticalSkills: num(anal),
            attitudeDiscipline: num(att),
            careerClarity: num(career),
            cocurricular: num(coco),
            parentInteraction: num(parentInt),
            overallImpression: num(overall),
            finalScore,
            panelRemarks: panelRemarks || undefined,
            meetingNotes: meetingNotes || undefined,
            strengths: strengths || undefined,
            areasForImprovement: areasForImprovement || undefined,
            scholarshipRecommendation: scholarshipRec,
            recommendationStatus: recommendation,
          },
        }
      }
      case 'prepare_merit': {
        const academicW = meritWeights?.academicWeight ?? 40
        const testW = meritWeights?.testWeight ?? 30
        const interviewW = meritWeights?.interviewWeight ?? 20
        const extraW = meritWeights?.extracurricularWeight ?? 10
        const testPct = admission.test?.percentage ?? 0
        const interviewPct = admission.interview?.finalScore ?? 0
        const academic = Number(academicScore) || 0
        const extra = Number(extraScore) || 0
        const totalMeritScore =
          (academic * academicW + testPct * testW + interviewPct * interviewW + extra * extraW) / 100
        return {
          status: 'evaluation',
          evaluation: {
            academicWeight: academicW,
            testWeight: testW,
            interviewWeight: interviewW,
            extracurricularWeight: extraW,
            academicScore: academic,
            testScore: testPct,
            interviewScore: interviewPct,
            extracurricularScore: extra,
            totalMeritScore: Math.round(totalMeritScore * 10) / 10,
          },
        }
      }
      case 'send_offer':
        return {
          status: 'offer_sent',
          offerSentAt: now,
          offerApprovedBy: offerApprovedBy || 'Principal',
          offerSentVia,
          offerLetterNotes: offerLetterNotes || undefined,
        }
      case 'waitlist':
        return { status: 'waitlisted', remarks: remarks || undefined }
      case 'mark_fee_pending':
        return {
          status: 'fee_pending',
          feePaymentStatus: 'pending',
          feeAmount: Number(feeAmount) || 0,
        }
      case 'confirm_fee':
        return {
          status: 'fee_pending',
          feePaymentStatus: 'paid',
          feeAmount: Number(feeAmount) || 0,
          feePaidDate: feePaidDate ? new Date(feePaidDate).toISOString() : now,
          feePaymentMode,
          feePaymentReference: feePaymentReference || undefined,
          feeConfirmedBy: defaultCreName || 'CRE',
          allocatedClass: allocatedClass || admission.applyingForClass,
          allocatedSection: allocatedSection || 'A',
          allocatedBatch: allocatedBatch || undefined,
          enrollmentDate: enrollmentDate ? new Date(enrollmentDate).toISOString() : now,
        }
      case 'close':
        return { status: 'closed', remarks: remarks || undefined }
      default:
        return {}
    }
  }

  const validateApplicationForm = () => {
    const errors: string[] = []
    if (!applicationBloodGroup.trim()) errors.push('Blood group is required')
    if (!applicationNationality.trim()) errors.push('Nationality is required')
    if (!applicationMotherTongue.trim()) errors.push('Mother tongue is required')
    if (!applicationAadhaarNumber.trim()) errors.push('Aadhaar number is required')
    else if (!/^\d{12}$/.test(applicationAadhaarNumber.trim())) errors.push('Aadhaar must be 12 digits')
    return errors
  }

  const handleSave = () => {
    if (action === 'submit_application') {
      const errors = validateApplicationForm()
      if (errors.length > 0) {
        setApplicationFormErrors(errors)
        return
      }
    }
    setApplicationFormErrors([])
    onConfirm(buildPatch())
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg w-[calc(100%-1.5rem)] max-h-[92vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{ACTION_TITLES[action]}</DialogTitle>
          <p className="text-sm text-[var(--color-muted)]">
            {admission.applicantFirstName} {admission.applicantLastName}
            {' · '}
            {admission.applicationNumber || admission.enquiryId}
          </p>
        </DialogHeader>

        <div className="space-y-3 text-sm py-1">
          {action === 'contact' && (
            <>
              <Input label="Contacted On" type="date" value={contactedAt} onChange={(e) => setContactedAt(e.target.value)} required />
              <div>
                <label className="block text-sm font-medium mb-1.5">Contact Method</label>
                <Select value={contactMethod} onValueChange={(v) => setContactMethod(v as ContactMethod)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CONTACT_METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Parent / Student Response</label>
                <Select value={contactResponse} onValueChange={(v) => setContactResponse(v as ContactResponse)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CONTACT_RESPONSES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Input label="Next Follow-up Date" type="date" value={nextFollowUpDate} onChange={(e) => setNextFollowUpDate(e.target.value)} />
              <Textarea label="Conversation Notes" value={contactNotes} onChange={(e) => setContactNotes(e.target.value)} placeholder="What was discussed? Any concerns?" />
            </>
          )}

          {action === 'approve_enquiry' && (
            <Input label="CRE Name (you)" value={creAssigned} onChange={(e) => setCreAssigned(e.target.value)} placeholder="Your name" />
          )}

          {action === 'mark_interested' && (
            <Textarea label="Interest Notes" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Why are they interested? Preferred class/year?" />
          )}

          {action === 'start_counselling' && (
            <>
              <Input label="Counsellor" value={counsellorAssigned} onChange={(e) => setCounsellorAssigned(e.target.value)} />
              <Input label="Session Date" type="date" value={counselledAt} onChange={(e) => setCounselledAt(e.target.value)} />
              <div>
                <label className="block text-sm font-medium mb-1.5">Counselling Method</label>
                <Select value={counsellingMethod} onValueChange={(v) => setCounsellingMethod(v as CounsellingMethod)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {COUNSELLING_METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <p className="text-sm font-medium mb-2">Topics Discussed</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {COUNSELLING_TOPICS.map((topic) => (
                    <Checkbox
                      key={topic}
                      label={topic}
                      checked={topics.includes(topic)}
                      onCheckedChange={() => toggleTopic(topic)}
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Checkbox label="Fee structure shared" checked={feeStructureShared} onCheckedChange={(c) => setFeeStructureShared(!!c)} />
                <Checkbox label="Brochure shared" checked={brochureShared} onCheckedChange={(c) => setBrochureShared(!!c)} />
                <Checkbox label="Scholarship discussed" checked={scholarshipDiscussed} onCheckedChange={(c) => setScholarshipDiscussed(!!c)} />
                <Checkbox label="Hostel discussed" checked={hostelDiscussed} onCheckedChange={(c) => setHostelDiscussed(!!c)} />
                <Checkbox label="Transport discussed" checked={transportDiscussed} onCheckedChange={(c) => setTransportDiscussed(!!c)} />
                <Checkbox label="Timeline clarified" checked={timelineClarified} onCheckedChange={(c) => setTimelineClarified(!!c)} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Parent Decision Readiness</label>
                <Select value={parentIntent} onValueChange={(v) => setParentIntent(v as typeof parentIntent)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ready">Ready to proceed</SelectItem>
                    <SelectItem value="considering">Still considering</SelectItem>
                    <SelectItem value="not_ready">Not ready</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Input label="Follow-up Date" type="date" value={nextFollowUpDate} onChange={(e) => setNextFollowUpDate(e.target.value)} />
              <Textarea label="Session Notes" value={counsellingNotes} onChange={(e) => setCounsellingNotes(e.target.value)} />
            </>
          )}

          {action === 'schedule_campus_visit' && (
            <>
              <Input label="Visit Date" type="date" value={campusVisitDate} onChange={(e) => setCampusVisitDate(e.target.value)} required />
              <Input label="Visit Time" type="time" value={campusVisitTime} onChange={(e) => setCampusVisitTime(e.target.value)} />
              <div>
                <label className="block text-sm font-medium mb-1.5">Visit Type</label>
                <Select value={campusVisitType} onValueChange={(v) => setCampusVisitType(v as typeof campusVisitType)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="individual">Individual</SelectItem>
                    <SelectItem value="group">Group Tour</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Input label="Attendees" value={campusVisitAttendees} onChange={(e) => setCampusVisitAttendees(e.target.value)} placeholder="Parent names, student" />
              <Checkbox label="Visit completed" checked={campusVisitCompleted} onCheckedChange={(c) => setCampusVisitCompleted(!!c)} />
              <Textarea label="Visit Notes" value={campusVisitNotes} onChange={(e) => setCampusVisitNotes(e.target.value)} />
            </>
          )}

          {(action === 'record_registration_fee' || action === 'confirm_registration_fee') && (
            <>
              <Input label="Registration Fee Amount" type="number" value={registrationFeeAmount} onChange={(e) => setRegistrationFeeAmount(e.target.value)} />
              <Input label="Payment Date" type="date" value={registrationFeeDate} onChange={(e) => setRegistrationFeeDate(e.target.value)} />
              <div>
                <label className="block text-sm font-medium mb-1.5">Payment Mode</label>
                <Select value={registrationFeeMode} onValueChange={setRegistrationFeeMode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upi">UPI</SelectItem>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="card">Card</SelectItem>
                    <SelectItem value="dd">Demand Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Input label="Reference / Receipt No." value={registrationFeeReference} onChange={(e) => setRegistrationFeeReference(e.target.value)} />
              {action === 'confirm_registration_fee' && (
                <div>
                  <label className="block text-sm font-medium mb-1.5">Issue Application Via</label>
                  <Select value={applicationIssuedVia} onValueChange={(v) => setApplicationIssuedVia(v as typeof applicationIssuedVia)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="email">Email (uses tenant SMTP)</SelectItem>
                      <SelectItem value="whatsapp">WhatsApp</SelectItem>
                      <SelectItem value="link">Share Link</SelectItem>
                      <SelectItem value="print">Printed Form</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </>
          )}

          {action === 'send_application_link' && (
            <p className="text-sm text-[var(--color-muted)]">
              Sends the application form link to <strong>{admission.parentEmail || 'parent email (missing)'}</strong> using this tenant’s SMTP settings.
            </p>
          )}

          {action === 'issue_application' && (
            <>
              <div>
                <label className="block text-sm font-medium mb-1.5">Shared Via</label>
                <Select value={applicationIssuedVia} onValueChange={(v) => setApplicationIssuedVia(v as typeof applicationIssuedVia)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="whatsapp">WhatsApp</SelectItem>
                    <SelectItem value="email">Email</SelectItem>
                    <SelectItem value="link">Share Link</SelectItem>
                    <SelectItem value="print">Printed Form</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Input label="Application Deadline" type="date" value={applicationDeadline} onChange={(e) => setApplicationDeadline(e.target.value)} />
            </>
          )}

          {action === 'submit_application' && (
            <>
              <p className="text-sm font-medium">Application Form Details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Blood Group" value={applicationBloodGroup} onChange={(e) => setApplicationBloodGroup(e.target.value)} required placeholder="e.g. B+" />
                <Input label="Nationality" value={applicationNationality} onChange={(e) => setApplicationNationality(e.target.value)} required />
                <Input label="Mother Tongue" value={applicationMotherTongue} onChange={(e) => setApplicationMotherTongue(e.target.value)} required />
                <Input label="Aadhaar Number" value={applicationAadhaarNumber} onChange={(e) => setApplicationAadhaarNumber(e.target.value)} required placeholder="12-digit number" />
              </div>
              {applicationFormErrors.length > 0 && (
                <ul className="rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/5 px-3 py-2 text-sm text-[var(--color-danger)] space-y-1">
                  {applicationFormErrors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              )}
              <p className="text-sm font-medium pt-1">Mandatory Documents Received</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Checkbox label="Photograph" checked={docPhoto} onCheckedChange={(c) => setDocPhoto(!!c)} />
                <Checkbox label="Academic records" checked={docAcademic} onCheckedChange={(c) => setDocAcademic(!!c)} />
                <Checkbox label="Transfer certificate" checked={docTc} onCheckedChange={(c) => setDocTc(!!c)} />
                <Checkbox label="Identity proof" checked={docId} onCheckedChange={(c) => setDocId(!!c)} />
                <Checkbox label="Address proof" checked={docAddress} onCheckedChange={(c) => setDocAddress(!!c)} />
                <Checkbox label="Birth certificate" checked={docBirth} onCheckedChange={(c) => setDocBirth(!!c)} />
              </div>
              <Checkbox label="Acknowledge receipt to parent" checked={applicationAcknowledged} onCheckedChange={(c) => setApplicationAcknowledged(!!c)} />
            </>
          )}

          {action === 'verify_data' && (
            <>
              <div>
                <label className="block text-sm font-medium mb-1.5">Verification Status</label>
                <Select value={verificationStatus} onValueChange={(v) => setVerificationStatus(v as VerificationStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="verified">Verified</SelectItem>
                    <SelectItem value="pending_clarification">Pending Clarification</SelectItem>
                    <SelectItem value="incomplete">Incomplete</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Checkbox label="Marksheets verified" checked={marksheetsVerified} onCheckedChange={(c) => setMarksheetsVerified(!!c)} />
                <Checkbox label="Identity proof validated" checked={identityVerified} onCheckedChange={(c) => setIdentityVerified(!!c)} />
                <Checkbox label="Eligibility certificates OK" checked={eligibilityVerified} onCheckedChange={(c) => setEligibilityVerified(!!c)} />
                <Checkbox label="Documents complete" checked={documentsComplete} onCheckedChange={(c) => setDocumentsComplete(!!c)} />
                <Checkbox label="Meets age criteria" checked={meetsAge} onCheckedChange={(c) => setMeetsAge(!!c)} />
                <Checkbox label="Meets academic marks" checked={meetsMarks} onCheckedChange={(c) => setMeetsMarks(!!c)} />
              </div>
              <Textarea
                label="Subject / Marks from Marksheets"
                value={academicSubjectsEntered}
                onChange={(e) => setAcademicSubjectsEntered(e.target.value)}
                placeholder="e.g. Math 85, Science 78, English 90 — Overall 84%"
              />
              <Textarea label="Discrepancies" value={discrepancies} onChange={(e) => setDiscrepancies(e.target.value)} />
            </>
          )}

          {action === 'schedule_test' && (
            <>
              <Input label="Test Date" type="date" value={testDate} onChange={(e) => setTestDate(e.target.value)} required />
              <Input label="Test Time" type="time" value={testTime} onChange={(e) => setTestTime(e.target.value)} />
              <div>
                <label className="block text-sm font-medium mb-1.5">Mode</label>
                <Select value={testMode} onValueChange={(v) => setTestMode(v as typeof testMode)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="offline">Offline</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Input label="Test Center / Hall" value={testCenter} onChange={(e) => setTestCenter(e.target.value)} />
              <Input label="Hall Ticket Number" value={hallTicketNumber} onChange={(e) => setHallTicketNumber(e.target.value)} />
              <Input label="Invigilator Name" value={invigilatorName} onChange={(e) => setInvigilatorName(e.target.value)} />
              <p className="text-xs text-[var(--color-muted)]">
                Parent will be emailed the test schedule when you save (requires SMTP).
              </p>
              <div>
                <p className="text-sm font-medium mb-2">Exam Subjects & Max Marks</p>
                <p className="text-xs text-[var(--color-muted)] mb-3">
                  Select subjects and set allocated marks for each. Students can only be scored up to that limit.
                </p>
                <div className="space-y-3">
                  {DEFAULT_TEST_SUBJECTS.map((subject) => {
                    const checked = selectedTestSubjects.includes(subject)
                    return (
                      <div key={subject} className="rounded-lg border border-[var(--color-border)] p-3 space-y-2">
                        <Checkbox
                          label={subject}
                          checked={checked}
                          onCheckedChange={() => toggleTestSubject(subject)}
                        />
                        {checked && (
                          <Input
                            label={`Allocated marks for ${subject}`}
                            type="number"
                            min={1}
                            value={subjectMaxMarksMap[subject] ?? '100'}
                            onChange={(e) => updateSubjectMaxMarks(subject, e.target.value)}
                            required
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
              {customTestSubjects.length > 0 && (
                <div className="space-y-3">
                  <p className="text-sm font-medium">Custom Subjects</p>
                  {customTestSubjects.map((subject) => (
                    <div
                      key={subject}
                      className="rounded-lg border border-[var(--color-border)] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium">{subject}</p>
                        <button
                          type="button"
                          className="text-xs text-[var(--color-muted)] hover:text-[var(--color-foreground)]"
                          onClick={() => removeCustomTestSubject(subject)}
                        >
                          Remove
                        </button>
                      </div>
                      <Input
                        label={`Allocated marks for ${subject}`}
                        type="number"
                        min={1}
                        value={subjectMaxMarksMap[subject] ?? '100'}
                        onChange={(e) => updateSubjectMaxMarks(subject, e.target.value)}
                        required
                      />
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-2 items-end">
                <Input
                  label="Add Custom Subject"
                  value={customSubjectInput}
                  onChange={(e) => setCustomSubjectInput(e.target.value)}
                  placeholder="e.g. Sanskrit, Computer Science"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addCustomTestSubject()
                    }
                  }}
                />
                <Button type="button" variant="outline" className="shrink-0 mb-0.5" onClick={addCustomTestSubject}>
                  Add
                </Button>
              </div>
              {selectedExamSubjectNames().length === 0 && (
                <p className="text-xs text-[var(--color-danger)]">Select at least one exam subject.</p>
              )}
              {hasInvalidSubjectAllocations() && (
                <p className="text-xs text-[var(--color-danger)]">
                  Each selected subject needs allocated marks greater than 0.
                </p>
              )}
            </>
          )}

          {action === 'record_test_scores' && (
            <>
              <div>
                <label className="block text-sm font-medium mb-1.5">Attendance</label>
                <Select value={testAttendance} onValueChange={(v) => setTestAttendance(v as typeof testAttendance)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="present">Present / Appeared</SelectItem>
                    <SelectItem value="absent">Absent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {testAttendance === 'present' && (
                scheduledExamSubjects().length > 0 ? (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--color-muted)]">
                      Enter marks only for subjects assigned during test scheduling.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {scheduledExamSubjects().map((subject) => {
                        const maxMarks = subject.maxMarks ?? 100
                        const scoreValue = subjectScores[subject.name] ?? ''
                        const scoreNum = Number(scoreValue)
                        const exceedsMax =
                          scoreValue !== '' && Number.isFinite(scoreNum) && scoreNum > maxMarks
                        return (
                          <div key={subject.name} className="space-y-1">
                            <Input
                              label={`${subject.name} (max ${maxMarks})`}
                              type="number"
                              min={0}
                              max={maxMarks}
                              value={scoreValue}
                              onChange={(e) => updateSubjectScore(subject.name, maxMarks, e.target.value)}
                              required
                            />
                            {exceedsMax && (
                              <p className="text-xs text-[var(--color-danger)]">
                                Cannot exceed allocated {maxMarks} marks
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                    {scoreValidationErrors.length > 0 && (
                      <div className="rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/5 p-3 space-y-1">
                        {scoreValidationErrors.map((error) => (
                          <p key={error} className="text-xs text-[var(--color-danger)]">{error}</p>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-[var(--color-danger)]">
                    No exam subjects were assigned. Schedule the test with subjects before recording marks.
                  </p>
                )
              )}
            </>
          )}

          {action === 'schedule_interview' && (
            <>
              <Input label="Interview Date" type="date" value={interviewDate} onChange={(e) => setInterviewDate(e.target.value)} required />
              <Input label="Interview Time" type="time" value={interviewTime} onChange={(e) => setInterviewTime(e.target.value)} />
              <Input label="Interviewer / Panel" value={interviewPanel} onChange={(e) => setInterviewPanel(e.target.value)} placeholder="Head of Section / Principal" />
              <Input
                label="Interviewer email (optional)"
                type="email"
                value={interviewerEmail}
                onChange={(e) => setInterviewerEmail(e.target.value)}
                placeholder="hos@school.com"
              />
              <div>
                <label className="block text-sm font-medium mb-1.5">Mode</label>
                <Select value={interviewMode} onValueChange={(v) => setInterviewMode(v as typeof interviewMode)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="offline">Offline</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Input label="Venue / Meeting Link" value={venueOrLink} onChange={(e) => setVenueOrLink(e.target.value)} />
              <p className="text-xs text-[var(--color-muted)]">
                Parent and school/HOS contacts will be emailed when you save.
              </p>
            </>
          )}

          {action === 'record_interview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Communication /10" type="number" value={comm} onChange={(e) => setComm(e.target.value)} />
                <Input label="Subject Knowledge /10" type="number" value={subj} onChange={(e) => setSubj(e.target.value)} />
                <Input label="Confidence /10" type="number" value={conf} onChange={(e) => setConf(e.target.value)} />
                <Input label="Analytical /10" type="number" value={anal} onChange={(e) => setAnal(e.target.value)} />
                <Input label="Attitude /10" type="number" value={att} onChange={(e) => setAtt(e.target.value)} />
                <Input label="Career Clarity /10" type="number" value={career} onChange={(e) => setCareer(e.target.value)} />
                <Input label="Co-curricular /10" type="number" value={coco} onChange={(e) => setCoco(e.target.value)} />
                <Input label="Parent Interaction /10" type="number" value={parentInt} onChange={(e) => setParentInt(e.target.value)} />
                <Input label="Overall Impression /20" type="number" value={overall} onChange={(e) => setOverall(e.target.value)} />
              </div>
              <Textarea
                label="Meeting notes (interview / parent interaction)"
                value={meetingNotes}
                onChange={(e) => setMeetingNotes(e.target.value)}
                rows={3}
              />
              <Textarea label="Strengths" value={strengths} onChange={(e) => setStrengths(e.target.value)} />
              <Textarea label="Areas for Improvement" value={areasForImprovement} onChange={(e) => setAreasForImprovement(e.target.value)} />
              <Textarea label="Panel Remarks" value={panelRemarks} onChange={(e) => setPanelRemarks(e.target.value)} />
              <Checkbox label="Scholarship recommendation" checked={scholarshipRec} onCheckedChange={(c) => setScholarshipRec(!!c)} />
              <div>
                <label className="block text-sm font-medium mb-1.5">Recommendation</label>
                <Select value={recommendation} onValueChange={(v) => setRecommendation(v as typeof recommendation)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="selected">Selected</SelectItem>
                    <SelectItem value="waitlisted">Waitlisted</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                    <SelectItem value="reinterview">Re-interview Required</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}

          {action === 'prepare_merit' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Academic Score %" type="number" value={academicScore} onChange={(e) => setAcademicScore(e.target.value)} />
              <Input label="Extracurricular Score %" type="number" value={extraScore} onChange={(e) => setExtraScore(e.target.value)} />
              <p className="col-span-2 text-xs text-[var(--color-muted)]">
                Weightage: Academic {meritWeights?.academicWeight ?? 40}% · Entrance Test {meritWeights?.testWeight ?? 30}% ·
                Interview {meritWeights?.interviewWeight ?? 20}% · Extracurricular {meritWeights?.extracurricularWeight ?? 10}%
                {admission.test?.percentage != null && ` · Test: ${admission.test.percentage}%`}
                {admission.interview?.finalScore != null && ` · Interview: ${admission.interview.finalScore}/100`}
              </p>
            </div>
          )}

          {action === 'send_offer' && (
            <>
              <Input label="Approved By (Principal / HOS)" value={offerApprovedBy} onChange={(e) => setOfferApprovedBy(e.target.value)} required />
              <div>
                <label className="block text-sm font-medium mb-1.5">Send Offer Via</label>
                <Select value={offerSentVia} onValueChange={(v) => setOfferSentVia(v as typeof offerSentVia)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="email">Email</SelectItem>
                    <SelectItem value="whatsapp">WhatsApp</SelectItem>
                    <SelectItem value="print">Print</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Textarea label="Offer Letter Notes" value={offerLetterNotes} onChange={(e) => setOfferLetterNotes(e.target.value)} />
              {offerSentVia === 'email' && (
                <p className="text-xs text-[var(--color-muted)]">
                  An offer letter email will be sent to {admission.parentEmail || 'the parent'} using tenant SMTP.
                </p>
              )}
            </>
          )}

          {(action === 'mark_fee_pending' || action === 'confirm_fee') && (
            <>
              <Input label="First Installment Amount" type="number" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} />
              {action === 'confirm_fee' && (
                <>
                  <Input label="Payment Date" type="date" value={feePaidDate} onChange={(e) => setFeePaidDate(e.target.value)} />
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Payment Mode</label>
                    <Select value={feePaymentMode} onValueChange={setFeePaymentMode}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="upi">UPI</SelectItem>
                        <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="card">Card</SelectItem>
                        <SelectItem value="dd">Demand Draft</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Input label="Payment Reference" value={feePaymentReference} onChange={(e) => setFeePaymentReference(e.target.value)} />
                  <Input label="Allocate Class" value={allocatedClass} onChange={(e) => setAllocatedClass(e.target.value)} />
                  <Input label="Section" value={allocatedSection} onChange={(e) => setAllocatedSection(e.target.value)} />
                  <Input label="Batch" value={allocatedBatch} onChange={(e) => setAllocatedBatch(e.target.value)} />
                  <Input label="Enrollment Date" type="date" value={enrollmentDate} onChange={(e) => setEnrollmentDate(e.target.value)} />
                  <p className="text-xs text-[var(--color-muted)]">
                    After enrollment, you will be taken to the student hub to complete subject registration and electives.
                  </p>
                </>
              )}
            </>
          )}

          {(action === 'reject' || action === 'close' || action === 'waitlist') && (
            <Textarea label="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} required />
          )}
        </div>

        <DialogFooter className="sticky bottom-0 bg-[var(--color-card)] pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            type="button"
            isLoading={isLoading}
            variant={action === 'reject' || action === 'close' ? 'destructive' : 'default'}
            disabled={
              (action === 'schedule_test' &&
                (selectedExamSubjectNames().length === 0 || hasInvalidSubjectAllocations())) ||
              (action === 'record_test_scores' &&
                testAttendance === 'present' &&
                (scheduledExamSubjects().length === 0 || scoreValidationErrors.length > 0))
            }
            onClick={handleSave}
          >
            Save & Continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

function num(v: string) {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function legacyExamSubjectsFromScores(admission: Admission): TestExamSubject[] {
  const test = admission.test
  if (!test) return []
  const legacy: TestExamSubject[] = []
  const push = (name: string, score?: number) => {
    if (score != null) legacy.push({ name, maxMarks: 100, score })
  }
  push('Mathematics', test.mathematicsScore)
  push('Science', test.scienceScore)
  push('English', test.englishScore)
  push('Logical Reasoning', test.logicalReasoningScore)
  push('General Knowledge', test.generalKnowledgeScore)
  return legacy
}
