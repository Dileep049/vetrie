import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, AlertTriangle, ExternalLink, Eye, Link2, UserPlus } from 'lucide-react'
import type { Admission } from '../types/admission'
import type { Student } from '../types/student'
import { formatDate } from '@/features/super-admin/utils/formatters'
import { AdmissionDetailModal } from './AdmissionDetailModal'
import { AdmissionStatusBadge, StudentStatusBadge } from './StatusBadges'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'

interface ExistingEnquiryMatchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentMatches: Student[]
  enquiryMatches: Array<Admission & { matchStrength?: 'strong' | 'phone_only'; matchedReasons?: string[] }>
  onLinkEnquiry: (enquiry: Admission) => void
  onContinueAsNew: () => void
  isSubmitting?: boolean
}

export function ExistingEnquiryMatchDialog({
  open,
  onOpenChange,
  studentMatches,
  enquiryMatches,
  onLinkEnquiry,
  onContinueAsNew,
  isSubmitting,
}: ExistingEnquiryMatchDialogProps) {
  const navigate = useNavigate()
  const [inspectingAdmission, setInspectingAdmission] = useState<Admission | null>(null)

  const hasStudentConflict = studentMatches.length > 0

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader module="admission">
            <DialogTitle className="flex items-center gap-2">
              {hasStudentConflict ? (
                <AlertCircle className="h-5 w-5 text-rose-300" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-300" />
              )}
              {hasStudentConflict ? 'Duplicate Student Record Found' : 'Existing Enquiry Found'}
            </DialogTitle>
            <DialogDescription>
              {hasStudentConflict
                ? 'A matching student already exists in the school database. Duplicate student registrations are blocked.'
                : 'A matching admission enquiry already exists. Review the details below and choose whether to link it or continue as a new student.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            {studentMatches.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                  Existing Student Matches
                </p>
                {studentMatches.map((st) => (
                  <div
                    key={st.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#082B4C]">
                          {st.firstName} {st.lastName}
                        </span>
                        <StudentStatusBadge status={st.status} />
                      </div>
                      <p className="text-xs text-[#52677D] mt-0.5">
                        Adm No: {st.admissionNumber} · Class {st.class}-{st.section} ·{' '}
                        {st.email || st.phone || '—'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onOpenChange(false)
                        navigate(`/students/${st.id}/profile`)
                      }}
                    >
                      View Student Profile
                      <ExternalLink className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {enquiryMatches.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                  Matching Enquiry / Admission Records
                </p>
                {enquiryMatches.map((adm) => (
                  <div
                    key={adm.id}
                    className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#082B4C]">
                            {adm.enquiryId || adm.id}
                          </span>
                          <AdmissionStatusBadge status={adm.status} />
                          {adm.matchStrength === 'phone_only' && (
                            <Badge variant="outline" className="text-[11px] bg-white">
                              Same parent mobile (possible sibling)
                            </Badge>
                          )}
                        </div>
                        <p className="font-semibold text-base text-[#082B4C] mt-1">
                          {adm.applicantFirstName} {adm.applicantLastName}
                        </p>
                        <p className="text-xs text-[#52677D]">
                          Parent: {adm.parentName} ({adm.parentPhone}) · Class {adm.applyingForClass} · Enquiry Date:{' '}
                          {formatDate(adm.createdAt)}
                        </p>
                        {adm.matchedReasons?.length ? (
                          <p className="text-[11px] text-amber-900 mt-1">
                            Matched on: {adm.matchedReasons.join(', ')}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setInspectingAdmission(adm)}
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" />
                          View Details
                        </Button>
                        {!hasStudentConflict && (
                          <Button
                            type="button"
                            size="sm"
                            isLoading={isSubmitting}
                            onClick={() => onLinkEnquiry(adm)}
                          >
                            <Link2 className="h-3.5 w-3.5 mr-1" />
                            Link Enquiry
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Back to Form
            </Button>
            {!hasStudentConflict && (
              <Button
                type="button"
                variant="secondary"
                isLoading={isSubmitting}
                onClick={onContinueAsNew}
              >
                <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                Continue as New
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdmissionDetailModal
        admission={inspectingAdmission}
        open={Boolean(inspectingAdmission)}
        onClose={() => setInspectingAdmission(null)}
      />
    </>
  )
}
