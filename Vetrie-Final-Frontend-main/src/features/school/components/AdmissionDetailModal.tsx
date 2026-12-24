import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ADMISSION_PIPELINE,
  ADMISSION_STATUS_LABELS,
  getStageActions,
  normalizeAdmissionStatus,
  STAGE_ACTION_LABELS,
  type Admission,
  type StageAction,
} from '../types/admission'
import { AdmissionStatusBadge } from './StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Dialog, DialogContent, DialogTitle, DialogDescription,
  Button,
  Drawer,
} from '@/components/ui'
import { cn } from '@/utils/cn'
import { ArrowRight, Calendar, ExternalLink, Pencil, Route, Undo2, X } from 'lucide-react'
import { canRevertAdmission } from '../utils/admissionRevert'
import { useParentVisits } from '../hooks/useSchool'
import { ScheduleParentVisitDialog } from './ScheduleParentVisitDialog'
import { DocumentVerificationPanel } from './DocumentVerificationPanel'

interface AdmissionDetailModalProps {
  admission: Admission | null
  open: boolean
  onClose: () => void
  canUpdate?: boolean
  onEdit?: (admission: Admission) => void
  onStageAction?: (admission: Admission, action: StageAction) => void
  onRevertStage?: (admission: Admission) => void
}

function Field({ label, value }: { label: string; value?: string | number | boolean | null }) {
  if (value === undefined || value === null || value === '') return null
  const display = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)
  return (
    <div className="min-w-0">
      <p className="text-xs text-[var(--color-muted)]">{label}</p>
      <p className="text-sm font-medium mt-0.5 break-words">{display}</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 space-y-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function ApplicationJourney({
  status,
  pipelineIndex,
}: {
  status: ReturnType<typeof normalizeAdmissionStatus>
  pipelineIndex: number
}) {
  return (
    <ol className="space-y-0">
      {ADMISSION_PIPELINE.map((stage, i) => {
        const done = pipelineIndex >= 0 && i < pipelineIndex
        const current = stage === status
        const upcoming = pipelineIndex >= 0 && i > pipelineIndex
        return (
          <li key={stage} className="flex gap-2.5">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  'h-2 w-2 rounded-full mt-1.5 shrink-0',
                  current && 'bg-[var(--color-primary)] ring-4 ring-[var(--color-primary)]/20',
                  done && 'bg-[var(--color-primary)]',
                  upcoming && 'bg-[var(--color-border)]',
                )}
              />
              {i < ADMISSION_PIPELINE.length - 1 && (
                <span
                  className={cn(
                    'w-px flex-1 min-h-[0.875rem]',
                    done || current ? 'bg-[var(--color-primary)]/40' : 'bg-[var(--color-border)]',
                  )}
                />
              )}
            </div>
            <p
              className={cn(
                'text-xs sm:text-sm pb-1.5 leading-snug',
                current && 'font-semibold text-[var(--color-foreground)]',
                !current && 'text-[var(--color-muted)]',
              )}
            >
              {ADMISSION_STATUS_LABELS[stage]}
              {current && (
                <span className="block sm:inline sm:ml-1.5 text-[10px] sm:text-xs text-[var(--color-primary)]">
                  Current
                </span>
              )}
            </p>
          </li>
        )
      })}
    </ol>
  )
}

function JourneyPanel({
  admission,
  status,
  pipelineIndex,
  actions,
  canUpdate,
  onStageAction,
  onActionClick,
  variant = 'sidebar',
  showActions = true,
  onRevertStage,
}: {
  admission: Admission
  status: ReturnType<typeof normalizeAdmissionStatus>
  pipelineIndex: number
  actions: StageAction[]
  canUpdate?: boolean
  onStageAction?: (admission: Admission, action: StageAction) => void
  onActionClick?: () => void
  variant?: 'sidebar' | 'drawer'
  showActions?: boolean
  onRevertStage?: (admission: Admission) => void
}) {
  const isDrawer = variant === 'drawer'

  return (
    <>
      {showActions && canUpdate && actions.length > 0 && onStageAction && (
        <div
          className={cn(
            'shrink-0 space-y-2',
            !isDrawer && 'p-3 sm:p-4 border-b border-[var(--color-border)]',
            isDrawer && 'pb-4 mb-4 border-b border-[var(--color-border)]',
          )}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            Advance Stage
          </p>
          <div className="flex flex-col gap-1.5">
            {actions.map((action) => (
              <Button
                key={action}
                size="sm"
                className="w-full justify-start text-left h-auto py-2"
                variant={action === 'reject' || action === 'close' ? 'outline' : 'default'}
                onClick={() => {
                  onStageAction(admission, action)
                  onActionClick?.()
                }}
              >
                {action !== 'reject' && action !== 'close' && (
                  <ArrowRight className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                )}
                {STAGE_ACTION_LABELS[action]}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className={cn('shrink-0', !isDrawer && 'p-3 sm:p-4 lg:flex-1 lg:overflow-hidden')}>
        {!isDrawer && <h3 className="text-sm font-semibold mb-3">Application Journey</h3>}
        <ApplicationJourney status={status} pipelineIndex={pipelineIndex} />
      </div>

      {canUpdate && canRevertAdmission(status) && onRevertStage && (
        <div className={cn('shrink-0', !isDrawer && 'p-3 sm:p-4 border-t border-[var(--color-border)]', isDrawer && 'pt-4 mt-4 border-t border-[var(--color-border)]')}>
          <Button
            size="sm"
            variant="outline"
            className="w-full justify-start text-[var(--color-danger)] border-[var(--color-danger)]/30 hover:bg-[var(--color-danger)]/5"
            onClick={() => onRevertStage(admission)}
          >
            <Undo2 className="h-3.5 w-3.5 mr-1.5 shrink-0" />
            Revert Stage
          </Button>
        </div>
      )}
    </>
  )
}

export function AdmissionDetailModal({
  admission,
  open,
  onClose,
  canUpdate,
  onEdit,
  onStageAction,
  onRevertStage,
}: AdmissionDetailModalProps) {
  const navigate = useNavigate()
  const [journeyOpen, setJourneyOpen] = useState(false)
  const [visitDialogOpen, setVisitDialogOpen] = useState(false)
  const { data: applicantVisitsData, refetch: refetchApplicantVisits } = useParentVisits({
    admissionId: admission?.id,
    limit: 20,
    enabled: Boolean(open && admission?.id),
  })
  const applicantVisits = applicantVisitsData?.data ?? []

  useEffect(() => {
    if (!open) setJourneyOpen(false)
  }, [open])

  if (!admission) return null

  const status = normalizeAdmissionStatus(admission.status)
  const actions = getStageActions(admission.status)
  const pipelineIndex = ADMISSION_PIPELINE.indexOf(status)
  const enrolledStudentId = admission.enrolledStudentId
  const showStudentHub = status === 'enrolled' && enrolledStudentId

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent
        className={cn(
          '!fixed !inset-0 !left-0 !top-0 !translate-x-0 !translate-y-0',
          '!w-full !max-w-none !h-[100dvh] !max-h-[100dvh]',
          '!rounded-none !border-0 !p-0 !gap-0',
          'flex flex-col overflow-hidden',
          '[&>button]:hidden',
        )}
      >
        {/* Fixed header */}
        <header className="shrink-0 z-10 flex items-start gap-3 border-b border-[var(--color-border)] bg-[var(--color-card)] px-4 py-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-base sm:text-lg font-semibold truncate">
              {admission.applicantFirstName} {admission.applicantLastName}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-[var(--color-muted)] mt-0.5 truncate">
              {admission.applicationNumber || admission.enquiryId}
              {' · '}Class {admission.applyingForClass}
            </DialogDescription>
            <div className="mt-2">
              <AdmissionStatusBadge status={admission.status} />
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {showStudentHub && (
              <Button
                size="sm"
                onClick={() => {
                  navigate(`/students/${enrolledStudentId}/enrollment`)
                  onClose()
                }}
              >
                <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                Open student hub
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="lg:hidden"
              onClick={() => setJourneyOpen(true)}
            >
              <Route className="h-3.5 w-3.5 mr-1.5" />
              Journey
            </Button>
            {canUpdate && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setVisitDialogOpen(true)}
              >
                <Calendar className="h-3.5 w-3.5 mr-1.5" />
                Schedule Visit
              </Button>
            )}
            {canUpdate && onEdit && (
              <Button size="sm" variant="outline" className="hidden sm:inline-flex" onClick={() => onEdit(admission)}>
                <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
              </Button>
            )}
            <Button size="icon" variant="ghost" aria-label="Close" onClick={onClose}>
              <X className="h-5 w-5" />
            </Button>
          </div>
        </header>

        {/* Mobile — stage actions at top (journey drawer is view-only) */}
        {canUpdate && actions.length > 0 && onStageAction && (
          <div className="lg:hidden shrink-0 border-b border-[var(--color-border)] bg-[var(--color-card)] px-4 py-2.5">
            <div className="flex gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {actions.map((action) => (
                <Button
                  key={action}
                  size="sm"
                  className="shrink-0 h-9"
                  variant={action === 'reject' || action === 'close' ? 'outline' : 'default'}
                  onClick={() => onStageAction(admission, action)}
                >
                  {action !== 'reject' && action !== 'close' && (
                    <ArrowRight className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                  )}
                  {STAGE_ACTION_LABELS[action]}
                </Button>
              ))}
            </div>
          </div>
        )}

        {canUpdate && canRevertAdmission(status) && onRevertStage && (
          <div className="lg:hidden shrink-0 border-b border-[var(--color-border)] bg-[var(--color-card)] px-4 py-2">
            <Button
              size="sm"
              variant="outline"
              className="w-full justify-center text-[var(--color-danger)] border-[var(--color-danger)]/30"
              onClick={() => onRevertStage(admission)}
            >
              <Undo2 className="h-3.5 w-3.5 mr-1.5" />
              Revert Stage
            </Button>
          </div>
        )}

        {/* Body: fixed journey + scrollable details */}
        <div className="flex flex-1 min-h-0 flex-col lg:flex-row overflow-hidden">
          {/* Desktop — fixed journey sidebar */}
          <aside className="hidden lg:flex shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-card)] lg:w-72 xl:w-80">
            <JourneyPanel
              admission={admission}
              status={status}
              pipelineIndex={pipelineIndex}
              actions={actions}
              canUpdate={canUpdate}
              onStageAction={onStageAction}
              onRevertStage={onRevertStage}
            />
          </aside>

          {/* Mobile — journey opens from left drawer */}
          <Drawer
            open={journeyOpen}
            onClose={() => setJourneyOpen(false)}
            title="Application Journey"
            description={ADMISSION_STATUS_LABELS[status]}
            side="left"
            overlayClassName="z-[60]"
            className="lg:hidden z-[60] max-w-[min(20rem,85vw)]"
          >
            <JourneyPanel
              admission={admission}
              status={status}
              pipelineIndex={pipelineIndex}
              actions={actions}
              variant="drawer"
              showActions={false}
              onRevertStage={onRevertStage}
            />
          </Drawer>

          {/* Scrollable application details */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-6">
            <div className="mx-auto max-w-3xl space-y-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Section title="Student">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <Field label="Enquiry ID" value={admission.enquiryId} />
                  <Field label="Application No." value={admission.applicationNumber} />
                  <Field label="Date of Birth" value={admission.dateOfBirth ? formatDate(admission.dateOfBirth) : undefined} />
                  <Field label="Gender" value={admission.gender} />
                  <Field label="Class Interested" value={admission.applyingForClass} />
                  <Field label="Academic Year" value={admission.preferredAcademicYear} />
                  <Field label="Country" value={admission.country} />
                  <Field label="State" value={admission.state} />
                  <Field label="City" value={admission.currentCity || admission.city} />
                  <Field label="Blood Group" value={admission.bloodGroup} />
                  <Field label="Nationality" value={admission.nationality} />
                  <Field label="Address" value={admission.address || admission.permanentAddress} />
                </div>
              </Section>

              <Section title="Parent / Guardian">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <Field label="Parent Name" value={admission.parentName} />
                  <Field label="Mobile" value={admission.parentPhone} />
                  <Field label="Email" value={admission.parentEmail} />
                  <Field label="Parent 2" value={admission.parents?.parent2Name} />
                  <Field label="Parent 2 Mobile" value={admission.parents?.parent2Mobile} />
                  <Field label="Occupation" value={admission.parents?.parent1Occupation} />
                </div>
              </Section>

              {admission.academicHistory && (
                <Section title="Previous Academic Details">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <Field
                      label="Previous / Current School"
                      value={
                        admission.academicHistory.notPreviouslyEnrolled
                          ? 'Not Previously Enrolled'
                          : admission.academicHistory.previousInstitution
                      }
                    />
                    <Field
                      label="Board / Syllabus"
                      value={
                        admission.academicHistory.previousBoardOther ||
                        admission.academicHistory.previousBoard ||
                        admission.academicHistory.boardUniversity
                      }
                    />
                    <Field label="School Locality" value={admission.academicHistory.previousSchoolLocality} />
                    <Field
                      label="Previous Class Completed"
                      value={
                        admission.academicHistory.previousClassCompleted ||
                        admission.academicHistory.qualification
                      }
                    />
                    <Field label="Percentage / CGPA" value={admission.academicHistory.percentageCgpa} />
                  </div>
                </Section>
              )}

              <Section title="CRE Tracking & Contact">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <Field label="Assigned CRE" value={admission.creAssigned} />
                  <Field label="Counsellor" value={admission.counsellorAssigned} />
                  <Field label="Source" value={String(admission.source).replace(/_/g, ' ')} />
                  <Field label="Last Contacted" value={admission.lastContactedAt ? formatDate(admission.lastContactedAt) : undefined} />
                  <Field label="Contact Method" value={admission.lastContactMethod?.replace(/_/g, ' ')} />
                  <Field label="Response" value={admission.lastContactResponse?.replace(/_/g, ' ')} />
                  <Field label="Follow-up Date" value={admission.followUpDate ? formatDate(admission.followUpDate) : undefined} />
                  <Field label="Campaign" value={admission.campaignName} />
                  <Field label="Referral" value={admission.referralName} />
                </div>
                {admission.contactLog && admission.contactLog.length > 0 && (
                  <div className="mt-2 space-y-2">
                    <p className="text-xs font-medium text-[var(--color-muted)]">Communication History</p>
                    {[...admission.contactLog].reverse().map((log, i) => (
                      <div key={i} className="rounded-lg bg-[var(--color-border)]/20 p-3 text-sm">
                        <p className="font-medium">
                          {formatDate(log.contactedAt)} · {log.method.replace(/_/g, ' ')} · {log.response.replace(/_/g, ' ')}
                        </p>
                        {log.notes && <p className="text-[var(--color-muted)] mt-1">{log.notes}</p>}
                        {log.contactedBy && <p className="text-xs text-[var(--color-muted)] mt-1">By {log.contactedBy}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </Section>

              {admission.counselling && (
                <Section title="Counselling">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <Field label="Method" value={admission.counselling.method?.replace(/_/g, ' ')} />
                    <Field label="Session Date" value={admission.counselling.counselledAt ? formatDate(admission.counselling.counselledAt) : undefined} />
                    <Field label="Parent Intent" value={admission.counselling.parentIntent?.replace(/_/g, ' ')} />
                    <Field label="Fee Structure Shared" value={admission.counselling.feeStructureShared} />
                    <Field label="Brochure Shared" value={admission.counselling.brochureShared} />
                    <Field label="Scholarship Discussed" value={admission.counselling.scholarshipDiscussed} />
                  </div>
                  {admission.counselling.topicsDiscussed && admission.counselling.topicsDiscussed.length > 0 && (
                    <p className="text-sm text-[var(--color-muted)]">
                      Topics: {admission.counselling.topicsDiscussed.join(', ')}
                    </p>
                  )}
                  {admission.counselling.notes && (
                    <p className="text-sm text-[var(--color-muted)]">{admission.counselling.notes}</p>
                  )}
                </Section>
              )}

              {(admission.campusVisitDate || admission.campusVisitType) && (
                <Section title="Campus Visit">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <Field label="Date" value={admission.campusVisitDate ? formatDate(admission.campusVisitDate) : undefined} />
                    <Field label="Time" value={admission.campusVisitTime} />
                    <Field label="Type" value={admission.campusVisitType} />
                    <Field label="Attendees" value={admission.campusVisitAttendees} />
                    <Field label="Completed" value={admission.campusVisitCompleted} />
                  </div>
                  {admission.campusVisitNotes && (
                    <p className="text-sm text-[var(--color-muted)]">{admission.campusVisitNotes}</p>
                  )}
                </Section>
              )}

              {(admission.registrationFeeAmount != null || admission.applicationIssuedAt) && (
                <Section title="Registration & Application">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <Field label="Reg. Fee" value={admission.registrationFeeAmount} />
                    <Field label="Fee Date" value={admission.registrationFeeDate ? formatDate(admission.registrationFeeDate) : undefined} />
                    <Field label="Fee Mode" value={admission.registrationFeeMode} />
                    <Field label="Fee Confirmed" value={admission.registrationFeeConfirmed} />
                    <Field label="Issued Via" value={admission.applicationIssuedVia} />
                    <Field label="Issued At" value={admission.applicationIssuedAt ? formatDate(admission.applicationIssuedAt) : undefined} />
                    <Field label="Submitted At" value={admission.applicationSubmittedAt ? formatDate(admission.applicationSubmittedAt) : undefined} />
                    <Field label="Deadline" value={admission.applicationDeadline} />
                  </div>
                  {admission.documentsReceived && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
                      <Field label="Photograph" value={admission.documentsReceived.photograph} />
                      <Field label="Academic Records" value={admission.documentsReceived.academicRecords} />
                      <Field label="TC" value={admission.documentsReceived.transferCertificate} />
                      <Field label="ID Proof" value={admission.documentsReceived.identityProof} />
                      <Field label="Address Proof" value={admission.documentsReceived.addressProof} />
                      <Field label="Birth Certificate" value={admission.documentsReceived.birthCertificate} />
                    </div>
                  )}
                </Section>
              )}

              {(admission.verification || admission.verificationStatus) && (
                <Section title="Verification & Eligibility">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <Field label="Status" value={admission.verificationStatus || admission.verification?.status} />
                    <Field label="Verified By" value={admission.verifiedBy || admission.verification?.verifiedBy} />
                    <Field label="Verified At" value={admission.verifiedAt ? formatDate(admission.verifiedAt) : undefined} />
                    <Field label="Marksheets OK" value={admission.verification?.marksheetsVerified} />
                    <Field label="Identity OK" value={admission.verification?.identityVerified} />
                    <Field label="Eligible" value={admission.eligibility?.result} />
                    <Field label="Age Criteria" value={admission.eligibility?.meetsAgeCriteria} />
                    <Field label="Marks Criteria" value={admission.eligibility?.meetsAcademicMarks} />
                  </div>
                  {admission.verification?.academicSubjectsEntered && (
                    <p className="text-sm text-[var(--color-muted)]">{admission.verification.academicSubjectsEntered}</p>
                  )}
                  {admission.verification?.discrepancies && (
                    <p className="text-sm text-[var(--color-danger)]">{admission.verification.discrepancies}</p>
                  )}
                  {canUpdate && (
                    <div className="pt-2 border-t border-[var(--color-border)]">
                      <DocumentVerificationPanel admissionId={admission.id} />
                    </div>
                  )}
                </Section>
              )}

              {canUpdate && !admission.verification && !admission.verificationStatus && ['application_submitted', 'application_in_progress'].includes(status) && (
                <Section title="Document Verification">
                  <DocumentVerificationPanel admissionId={admission.id} />
                </Section>
              )}

              {(admission.test || admission.interview || admission.evaluation) && (
                <Section title="Assessment">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <Field label="Test Date" value={admission.test?.testDate} />
                    <Field label="Test Mode" value={admission.test?.testMode} />
                    <Field label="Hall Ticket" value={admission.test?.hallTicketNumber} />
                    <Field label="Test Attendance" value={admission.test?.attendanceStatus} />
                    <Field label="Test Score %" value={admission.test?.percentage} />
                    <Field label="Test Result" value={admission.test?.resultStatus} />
                    <Field label="Interview Date" value={admission.interview?.interviewDate || admission.interviewDate} />
                    <Field label="Interview Panel" value={admission.interview?.interviewPanel} />
                    <Field label="Interview Score" value={admission.interview?.finalScore} />
                    <Field label="Recommendation" value={admission.interview?.recommendationStatus} />
                    <Field label="Merit Score" value={admission.evaluation?.totalMeritScore} />
                  </div>
                  {admission.test?.examSubjects && admission.test.examSubjects.length > 0 && (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs font-medium text-[var(--color-muted)]">Exam Subjects</p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {admission.test.examSubjects.map((subject) => (
                          <Field
                            key={subject.name}
                            label={subject.name}
                            value={
                              subject.score != null
                                ? `${subject.score}${subject.maxMarks != null ? ` / ${subject.maxMarks}` : ''}`
                                : subject.maxMarks != null
                                  ? `— / ${subject.maxMarks}`
                                  : 'Scheduled'
                            }
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  {admission.interview?.panelRemarks && (
                    <p className="text-sm text-[var(--color-muted)]">{admission.interview.panelRemarks}</p>
                  )}
                </Section>
              )}

              {(admission.offerSentAt || admission.feePaymentStatus || admission.enrollmentNumber) && (
                <Section title="Offer, Fee & Enrollment">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <Field label="Offer Sent" value={admission.offerSentAt ? formatDate(admission.offerSentAt) : undefined} />
                    <Field label="Approved By" value={admission.offerApprovedBy} />
                    <Field label="Offer Via" value={admission.offerSentVia} />
                    <Field label="Fee Status" value={admission.feePaymentStatus} />
                    <Field label="Fee Amount" value={admission.feeAmount} />
                    <Field label="Fee Mode" value={admission.feePaymentMode} />
                    <Field label="Enrollment No." value={admission.enrollmentNumber} />
                    <Field label="Enrollment Date" value={admission.enrollmentDate ? formatDate(admission.enrollmentDate) : undefined} />
                    <Field
                      label="Class / Section"
                      value={
                        admission.allocatedClass
                          ? `${admission.allocatedClass}-${admission.allocatedSection || 'A'}`
                          : undefined
                      }
                    />
                    <Field label="Batch" value={admission.allocatedBatch} />
                  </div>
                </Section>
              )}

              {applicantVisits.length > 0 && (
                <Section title={`Campus Visit History (${applicantVisits.length})`}>
                  <div className="space-y-2">
                    {applicantVisits.map((v) => (
                      <div key={v.id} className="rounded-lg border border-[var(--color-border)] p-2.5 text-xs flex flex-wrap justify-between gap-2">
                        <div>
                          <p className="font-medium capitalize">{v.purpose.replace(/_/g, ' ')} · {v.visitDate?.slice(0, 10)} {v.visitTime}</p>
                          {v.feedback && <p className="text-[var(--color-muted)] mt-0.5">Feedback: {v.feedback}</p>}
                          {v.nextFollowUpDate && <p className="text-[var(--color-muted)]">Follow-up: {v.nextFollowUpDate.slice(0, 10)}</p>}
                        </div>
                        <span className="capitalize font-medium text-[#008C95]">{v.status.replace(/_/g, ' ')}</span>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {(admission.notes || admission.remarks) && (
                <Section title="Notes">
                  {admission.remarks && <p className="text-sm text-[var(--color-muted)]">{admission.remarks}</p>}
                  {admission.notes && <p className="text-sm text-[var(--color-muted)]">{admission.notes}</p>}
                </Section>
              )}
            </div>
          </div>
        </div>
      </DialogContent>

      <ScheduleParentVisitDialog
        open={visitDialogOpen}
        onOpenChange={setVisitDialogOpen}
        prefill={{
          admissionId: admission.id,
          familyId: admission.familyId,
          enquiryId: admission.enquiryId,
          applicationNumber: admission.applicationNumber,
          parentName: admission.parentName,
          studentName: `${admission.applicantFirstName} ${admission.applicantLastName}`.trim(),
          mobile: admission.parentPhone,
          email: admission.parentEmail,
          interestedClass: admission.applyingForClass,
          assignedCreName: admission.creAssigned,
        }}
        onSaved={() => void refetchApplicantVisits()}
      />
    </Dialog>
  )
}
