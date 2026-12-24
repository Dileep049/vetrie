import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Link2,
  Mail,
  Phone,
  SkipForward,
  Star,
  Unlink,
  UserPlus,
  Users,
} from 'lucide-react'
import type { Admission } from '../../types/admission'
import type { StudentParentLinkItem, StudentProfile } from '../../types/student'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useStudentMutations } from '../../hooks/useSchool'
import { schoolService } from '../../services/schoolService'
import {
  StudentParentManager,
} from '../StudentParentManager'
import { toStudentParentInputs, type StudentParentDraft } from '../../utils/studentParentUtils'
import { EnquiryPickerDialog } from '../EnquiryPickerDialog'
import { AdmissionDetailModal } from '../AdmissionDetailModal'
import {
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'
import { formatDate } from '@/features/super-admin/utils/formatters'
import { Field, Section } from './shared'
import { useStudentHub } from './hubContext'

interface Props {
  data: StudentProfile
  canManageSensitive?: boolean
}

export function StudentProfileTab({ data, canManageSensitive }: Props) {
  const navigate = useNavigate()
  const { basePath, canSection } = useStudentHub()
  const { can } = usePermissions()
  const { linkParent, updateParentLink, unlinkParent, linkEnquiry } = useStudentMutations()

  const student = data.student
  const canUpdate = can('student.update') && canSection('personal', 'edit')
  const showParentsSection = canSection('parent_guardian', 'view')
  const showEmergencySection = canSection('emergency_contacts', 'view')
  const showSensitive = Boolean(data.canViewSensitive && canManageSensitive !== false)

  const [linkParentOpen, setLinkParentOpen] = useState(false)
  const [linkDrafts, setLinkDrafts] = useState<StudentParentDraft[]>([])
  const [unlinkTarget, setUnlinkTarget] = useState<StudentParentLinkItem | null>(null)
  const [linkEnquiryOpen, setLinkEnquiryOpen] = useState(false)
  const [inspectingAdmission, setInspectingAdmission] = useState<Admission | null>(null)
  const [loadingAdmissionId, setLoadingAdmissionId] = useState<string | null>(null)

  const linkedParents: StudentParentLinkItem[] =
    data.parents && data.parents.length > 0
      ? data.parents
      : data.parent
        ? [
            {
              linkId: `legacy-${data.parent.id}`,
              parentId: data.parent.id,
              firstName: data.parent.firstName,
              lastName: data.parent.lastName,
              email: data.parent.email,
              phone: data.parent.phone,
              occupation: data.parent.occupation,
              relationship: (['father', 'mother', 'guardian', 'other'].includes(
                String(data.parent.relation || '').toLowerCase(),
              )
                ? String(data.parent.relation).toLowerCase()
                : 'guardian') as StudentParentLinkItem['relationship'],
              isPrimary: true,
            },
          ]
        : []

  const journeyStages = data.registrationJourney ?? []
  const enquiryStage = journeyStages.find((s) => s.key === 'enquiry')
  const missingEnquiryLink =
    !student.enquiryId && !student.admissionId && enquiryStage?.status !== 'completed'

  const openAdmissionInspection = async (admissionId: string) => {
    try {
      setLoadingAdmissionId(admissionId)
      const adm = await schoolService.getAdmission(admissionId)
      setInspectingAdmission(adm)
    } catch {
      navigate('/admissions')
    } finally {
      setLoadingAdmissionId(null)
    }
  }

  const handleSaveNewLinkedParents = async () => {
    if (linkDrafts.length === 0) return
    const inputs = toStudentParentInputs(linkDrafts)
    for (const item of inputs) {
      await linkParent.mutateAsync({ studentId: student.id, data: item })
    }
    setLinkDrafts([])
    setLinkParentOpen(false)
  }

  return (
    <div className="space-y-4 max-w-5xl">
      <Section title="Personal information">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Student ID" value={student.studentCode || student.admissionNumber} />
          <Field label="Admission no." value={student.admissionNumber} />
          <Field label="Roll number" value={student.rollNumber} />
          <Field label="Date of birth" value={formatDate(student.dateOfBirth)} />
          <Field label="Gender" value={student.gender} />
          <Field label="Email" value={student.email} />
          <Field label="Phone" value={student.phone} />
          <Field label="Nationality" value={student.nationality} />
          <Field label="Religion" value={student.religion} />
          <Field label="Mother tongue" value={student.motherTongue} />
          <Field
            label="Address"
            value={[student.address, student.city, student.state, student.country, student.pincode].filter(Boolean).join(', ')}
          />
          {student.academicHistory?.previousInstitution && (
            <Field label="Previous School" value={student.academicHistory.previousInstitution} />
          )}
          {(student.academicHistory?.previousBoardOther || student.academicHistory?.previousBoard) && (
            <Field
              label="Previous Board / Syllabus"
              value={student.academicHistory.previousBoardOther || student.academicHistory.previousBoard}
            />
          )}
        </div>
        {data.canViewEmergencyHealth && (
          <p className="text-sm mt-3">
            <NavLink to={`${basePath}/health`} className="text-[var(--color-primary)] underline">
              View health records → Health tab
            </NavLink>
          </p>
        )}
      </Section>

      {/* Two-way Linked Parents / Guardians */}
      {showParentsSection && (
        <Section title={`Linked Parents / Guardians (${linkedParents.length})`}>
        <div className="flex flex-wrap items-center justify-between gap-2 -mt-1 pb-2">
          <p className="text-xs text-[var(--color-muted)]">
            Two-way connected parent &amp; guardian profiles. Editing a parent updates all linked siblings automatically.
          </p>
          {canUpdate && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setLinkDrafts([])
                setLinkParentOpen(true)
              }}
            >
              <UserPlus className="h-3.5 w-3.5 mr-1.5" />
              Link / Add Parent
            </Button>
          )}
        </div>

        {linkedParents.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-sm text-amber-950">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">No parent/guardian linked yet</p>
                <p className="text-xs text-amber-800">
                  Safely link an existing parent or create a new guardian record for this student.
                </p>
              </div>
            </div>
            {canUpdate && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setLinkDrafts([])
                  setLinkParentOpen(true)
                }}
              >
                <Link2 className="h-3.5 w-3.5 mr-1.5" />
                Link Parent
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {linkedParents.map((p) => {
              const canUnlinkThis = linkedParents.length > 1 && !p.linkId.startsWith('legacy-')
              return (
                <div
                  key={p.linkId || p.parentId}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#D5E5F1] bg-[#F8FCFF] p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#082B4C]">
                          {p.firstName} {p.lastName}
                        </span>
                        <Badge variant="outline" className="capitalize text-xs">
                          {p.relationship}
                        </Badge>
                        {p.isPrimary && (
                          <Badge className="bg-teal-600 text-white text-[11px] gap-1">
                            <Star className="h-3 w-3" /> Primary
                          </Badge>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-[var(--color-muted)]">
                        {p.parentId}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs text-[#52677D]">
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-teal-600" />
                        <span>{p.phone || '—'}</span>
                        {p.alternatePhone ? <span>· Alt: {p.alternatePhone}</span> : null}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-teal-600" />
                        <span className="break-all">{p.email || '—'}</span>
                      </p>
                      {p.occupation ? (
                        <p className="text-xs text-[#52677D]">Occupation: {p.occupation}</p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2EFF7]">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => navigate(`/parents?view=${encodeURIComponent(p.parentId)}`)}
                    >
                      <Users className="h-3.5 w-3.5 mr-1.5" />
                      View Parent Profile
                    </Button>
                    {canUpdate && !p.isPrimary && !p.linkId.startsWith('legacy-') && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          updateParentLink.mutate({
                            studentId: student.id,
                            linkId: p.linkId,
                            data: { isPrimary: true },
                          })
                        }
                      >
                        Set Primary
                      </Button>
                    )}
                    {canUpdate && canUnlinkThis && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() => setUnlinkTarget(p)}
                      >
                        <Unlink className="h-3.5 w-3.5 mr-1" />
                        Unlink
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {showEmergencySection && (student.emergencyContacts?.length ?? 0) > 0 && (
          <div className="pt-3 space-y-2">
            <p className="text-xs font-medium text-[var(--color-muted)]">Additional emergency contacts</p>
            {student.emergencyContacts!.map((c, i) => (
              <div key={`${c.phone}-${i}`} className="text-sm rounded-lg border border-[var(--color-border)] p-2">
                <p className="font-medium">{c.name}{c.relation ? ` (${c.relation})` : ''}</p>
                <p className="text-xs text-[var(--color-muted)]">{c.phone}{c.email ? ` · ${c.email}` : ''}</p>
              </div>
            ))}
          </div>
        )}
      </Section>
      )}

      {/* Family & Siblings Card */}
      {data.family && (
        <Section title={`Family & Siblings (${data.family.familyCode})`}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[#082B4C]">{data.family.familyName}</p>
              <p className="text-xs text-[var(--color-muted)]">
                Family ID: <span className="font-mono font-semibold">{data.family.familyCode}</span> ·{' '}
                {data.family.siblingsCount} sibling(s) linked
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => navigate(`/parents?tab=families&familyId=${encodeURIComponent(data.family!.familyId)}`)}
            >
              <Users className="h-3.5 w-3.5 mr-1.5" />
              View Family Profile
            </Button>
          </div>
          {data.family.siblings.length === 0 ? (
            <p className="text-xs text-[var(--color-muted)] pt-2">
              No sibling records are linked to this family or visible under your current access scope.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {data.family.siblings.map((sib) => (
                <div
                  key={sib.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#D5E5F1] bg-[#F8FCFF] p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#082B4C] truncate">
                      {sib.firstName} {sib.lastName}
                    </p>
                    <p className="text-xs text-[#52677D]">
                      Class {sib.class}-{sib.section} · {sib.admissionNumber || sib.studentCode}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge variant={sib.status === 'active' ? 'success' : 'secondary'} className="text-[10px]">
                      {sib.status}
                    </Badge>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => navigate(`/students/${encodeURIComponent(sib.id)}`)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      {/* Registration History / Student Journey */}
      <Section title="Registration History / Student Journey">
        <div className="flex flex-wrap items-center justify-between gap-2 -mt-1 pb-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted)]">
            <span>End-to-end lifecycle from initial enquiry to registered student profile.</span>
            {student.registrationMode && (
              <Badge variant="outline" className="capitalize">
                Mode: {student.registrationMode} Registration
              </Badge>
            )}
          </div>
          {canUpdate && missingEnquiryLink && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setLinkEnquiryOpen(true)}
            >
              <Link2 className="h-3.5 w-3.5 mr-1.5" />
              Link Existing Enquiry
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-3 border-b border-[var(--color-border)]">
          <Field label="Enrollment date" value={formatDate(student.enrollmentDate)} />
          <Field label="Enquiry ID" value={student.enquiryId || data.admission?.enquiryNumber} />
          <Field label="Application No." value={student.applicationNumber} />
          <Field label="Enrollment no." value={data.admission?.enrollmentNumber || student.admissionNumber} />
          <Field label="Academic year" value={student.academicYear || data.admission?.preferredAcademicYear} />
          <Field label="Admission status" value={data.admission?.status} />
        </div>

        {journeyStages.length > 0 && (
          <ol className="relative space-y-4 pt-3 pl-5 border-l-2 border-[#CBE0EE] ml-2.5">
            {journeyStages.map((stage) => {
              const Icon =
                stage.status === 'completed'
                  ? CheckCircle2
                  : stage.status === 'skipped'
                    ? SkipForward
                    : stage.status === 'missing'
                      ? AlertTriangle
                      : Clock
              const iconClasses =
                stage.status === 'completed'
                  ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                  : stage.status === 'skipped'
                    ? 'bg-slate-100 text-slate-600 border-slate-300'
                    : stage.status === 'missing'
                      ? 'bg-amber-100 text-amber-700 border-amber-300'
                      : 'bg-sky-100 text-sky-700 border-sky-300'

              return (
                <li key={stage.key} className="relative pl-4">
                  <span
                    className={`absolute -left-[31px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full border ${iconClasses}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-[#E2EFF7] bg-[#FAFDFF] p-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-[#082B4C]">
                          {stage.title}
                        </span>
                        <Badge
                          variant={stage.status === 'completed' ? 'default' : 'outline'}
                          className="text-[11px] capitalize"
                        >
                          {stage.status}
                        </Badge>
                        {stage.referenceId && (
                          <Badge variant="secondary" className="font-mono text-[11px]">
                            {stage.referenceId}
                          </Badge>
                        )}
                      </div>
                      {stage.detail && (
                        <p className="text-xs text-[#52677D]">{stage.detail}</p>
                      )}
                      {(stage.date || stage.responsibleUser) && (
                        <p className="text-[11px] text-[var(--color-muted)]">
                          {stage.date ? `Date: ${formatDate(stage.date)}` : ''}
                          {stage.date && stage.responsibleUser ? ' · ' : ''}
                          {stage.responsibleUser ? `Recorded by: ${stage.responsibleUser}` : ''}
                        </p>
                      )}
                    </div>

                    {stage.linkTarget && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        isLoading={loadingAdmissionId === stage.linkTarget.id}
                        onClick={() => {
                          if (stage.linkTarget!.kind === 'parent') {
                            navigate(`/parents?view=${encodeURIComponent(stage.linkTarget!.id)}`)
                          } else {
                            void openAdmissionInspection(stage.linkTarget!.id)
                          }
                        }}
                      >
                        {stage.linkTarget.label || 'View Record'}
                        <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </Section>

      <Section title="Hostel / transport">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Hostel required" value={student.hostelRequired} />
          <Field label="Hostel block" value={student.hostelBlock} />
          <Field label="Hostel room" value={student.hostelRoom} />
          <Field label="Transport required" value={student.transportRequired} />
          <Field label="Route" value={student.transportRoute} />
          <Field label="Stop" value={student.transportStop} />
        </div>
      </Section>

      {showSensitive && (
        <Section title="Sensitive information">
          <p className="text-xs text-[var(--color-muted)]">
            Visible only to Admin, Principal, HR, HOD, and Super Admin. Health details are on the Health tab.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Aadhaar" value={student.aadhaarNumber} />
            <Field label="Biometric reference" value={student.biometricRef} />
          </div>
        </Section>
      )}

      {/* Add / Link Parent Modal */}
      <Dialog open={linkParentOpen} onOpenChange={setLinkParentOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader module="student">
            <DialogTitle>Link or Add Parent / Guardian</DialogTitle>
            <DialogDescription>
              Search an existing parent record or create a new parent/guardian and link them to {student.firstName} {student.lastName}.
            </DialogDescription>
          </DialogHeader>
          <StudentParentManager
            value={linkDrafts}
            onChange={setLinkDrafts}
            tenantId={student.tenantId}
            schoolId={student.schoolId}
            studentAddress={{
              address: student.address,
              city: student.city,
              state: student.state,
              pincode: student.pincode,
            }}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setLinkParentOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={linkDrafts.length === 0}
              isLoading={linkParent.isPending}
              onClick={() => void handleSaveNewLinkedParents()}
            >
              Link Selected Parent(s)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(unlinkTarget)}
        onOpenChange={() => setUnlinkTarget(null)}
        title="Unlink parent from student?"
        description={`Unlink "${unlinkTarget?.firstName} ${unlinkTarget?.lastName}" from ${student.firstName} ${student.lastName}? The parent record itself will remain intact.`}
        confirmLabel="Unlink Parent"
        variant="destructive"
        isLoading={unlinkParent.isPending}
        onConfirm={() => {
          if (!unlinkTarget) return
          unlinkParent.mutate(
            { studentId: student.id, linkId: unlinkTarget.linkId },
            { onSuccess: () => setUnlinkTarget(null) },
          )
        }}
      />

      <EnquiryPickerDialog
        open={linkEnquiryOpen}
        onOpenChange={setLinkEnquiryOpen}
        tenantId={student.tenantId}
        schoolId={student.schoolId}
        title="Link Existing Enquiry to Student"
        description={`Attach an existing unconverted enquiry record to ${student.firstName} ${student.lastName}'s Registration History.`}
        onSelect={(adm) => {
          linkEnquiry.mutate({
            studentId: student.id,
            data: { admissionId: adm.id },
          })
        }}
      />

      <AdmissionDetailModal
        admission={inspectingAdmission}
        open={Boolean(inspectingAdmission)}
        onClose={() => setInspectingAdmission(null)}
      />
    </div>
  )
}
