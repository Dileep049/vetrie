import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Calendar,
  ExternalLink,
  GitMerge,
  GraduationCap,
  Heart,
  History,
  Link2,
  Mail,
  Phone,
  Scissors,
  UserPlus,
  Users,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import {
  schoolKeys,
  useFamilyDashboard,
  useFamilyDetail,
  useParents,
  useStudents,
} from '../hooks/useSchool'
import { schoolService } from '../services/schoolService'
import { ScheduleParentVisitDialog } from './ScheduleParentVisitDialog'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'

interface FamilyDetailDialogProps {
  familyId: string | null
  onClose: () => void
  onOpenParent?: (parentId: string) => void
  canManage?: boolean
}

export function FamilyDetailDialog({
  familyId,
  onClose,
  onOpenParent,
  canManage = true,
}: FamilyDetailDialogProps) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { data, isLoading, isError, refetch } = useFamilyDetail(familyId)

  const [scheduleVisitOpen, setScheduleVisitOpen] = useState(false)
  const [linkModalOpen, setLinkModalOpen] = useState(false)
  const [linkType, setLinkType] = useState<'student' | 'parent'>('student')
  const [linkMemberId, setLinkMemberId] = useState('')
  const [mergeModalOpen, setMergeModalOpen] = useState(false)
  const [mergeSourceId, setMergeSourceId] = useState('')
  const [separateTarget, setSeparateTarget] = useState<{
    memberType: 'student' | 'parent'
    memberId: string
    label: string
  } | null>(null)
  const [busy, setBusy] = useState(false)

  const { data: allStudents } = useStudents({ limit: 100 })
  const { data: allParents } = useParents({ limit: 100 })
  const { data: allFamilies } = useFamilyDashboard({ limit: 100 })

  const family = data?.family
  const parents = data?.parents ?? []
  const enrolledStudents = data?.enrolledStudents ?? []
  const pipelineAdmissions = data?.pipelineAdmissions ?? []
  const formerStudents = data?.formerStudents ?? []
  const campusVisits = data?.campusVisits ?? []

  const refreshFamily = () => {
    void refetch()
    qc.invalidateQueries({ queryKey: schoolKeys.families() })
    qc.invalidateQueries({ queryKey: schoolKeys.parents({}) })
    qc.invalidateQueries({ queryKey: schoolKeys.students({}) })
  }

  const primaryParent = parents[0]

  const handleLinkMember = async () => {
    if (!familyId || !linkMemberId) return
    try {
      setBusy(true)
      await schoolService.linkFamilyMember(
        familyId,
        linkType === 'student' ? { studentId: linkMemberId } : { parentId: linkMemberId },
      )
      toast.success('Member linked to family')
      setLinkModalOpen(false)
      setLinkMemberId('')
      refreshFamily()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to link member')
    } finally {
      setBusy(false)
    }
  }

  const handleMergeFamily = async () => {
    if (!familyId || !mergeSourceId || mergeSourceId === familyId) return
    try {
      setBusy(true)
      await schoolService.mergeFamilies(familyId, mergeSourceId)
      toast.success('Families merged cleanly')
      setMergeModalOpen(false)
      setMergeSourceId('')
      refreshFamily()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to merge families')
    } finally {
      setBusy(false)
    }
  }

  const handleSeparateMember = async () => {
    if (!familyId || !separateTarget) return
    try {
      setBusy(true)
      await schoolService.separateFamilyMember(
        familyId,
        separateTarget.memberType === 'student'
          ? { studentId: separateTarget.memberId }
          : { parentId: separateTarget.memberId },
      )
      toast.success('Member moved to separate family')
      setSeparateTarget(null)
      refreshFamily()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to separate member')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Dialog open={Boolean(familyId)} onOpenChange={(o) => { if (!o) onClose() }}>
        <DialogContent className="max-w-4xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader icon={<Users className="h-5 w-5" />}>
            <DialogTitle>
              {family ? `${family.familyName} (${family.familyCode})` : 'Family Profile'}
            </DialogTitle>
            <DialogDescription>
              Centralized household directory showing linked parents, enrolled students, admission pipeline children, and campus visits.
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="py-10 text-center text-sm text-[var(--color-muted)]">
              Loading family record...
            </div>
          ) : isError || !family ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
              Unable to load family details or access denied.
            </div>
          ) : (
            <div className="space-y-5 py-1">
              {/* Summary & Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D5E6F2] bg-[#F5FAFD] p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono bg-white">
                      {family.familyCode}
                    </Badge>
                    <Badge variant={family.status === 'active' ? 'success' : 'secondary'}>
                      {family.status}
                    </Badge>
                    {family.campus && (
                      <Badge variant="outline" className="bg-white">{family.campus}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-[#52677D]">
                    Total Children: <strong>{data.stats.totalChildren}</strong> · Enrolled:{' '}
                    <strong>{data.stats.enrolledCount}</strong> · In Pipeline:{' '}
                    <strong>{data.stats.pipelineCount}</strong> · Former:{' '}
                    <strong>{data.stats.formerCount}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setScheduleVisitOpen(true)}
                  >
                    <Calendar className="h-3.5 w-3.5 mr-1.5" />
                    + Schedule Visit
                  </Button>
                  {canManage && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setLinkType('student')
                          setLinkMemberId('')
                          setLinkModalOpen(true)
                        }}
                      >
                        <Link2 className="h-3.5 w-3.5 mr-1.5" />
                        Link Member
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setMergeSourceId('')
                          setMergeModalOpen(true)
                        }}
                      >
                        <GitMerge className="h-3.5 w-3.5 mr-1.5" />
                        Merge Family
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Parents */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-[#082B4C] flex items-center gap-2">
                  <Heart className="h-4 w-4 text-[#008C95]" />
                  Parents &amp; Guardians ({parents.length})
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {parents.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-[#D5E5F1] bg-white p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#082B4C]">
                            {p.firstName} {p.lastName}
                          </span>
                          <Badge variant="outline" className="capitalize text-[11px]">
                            {p.relation}
                          </Badge>
                        </div>
                        <div className="mt-1 space-y-0.5 text-xs text-[#52677D]">
                          <p className="flex items-center gap-1.5">
                            <Phone className="h-3 w-3 text-[#008C95]" /> {p.phone}
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Mail className="h-3 w-3 text-[#008C95]" /> {p.email}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-[#EDF4FA]">
                        {onOpenParent && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onOpenParent(p.id)}
                          >
                            View Parent
                          </Button>
                        )}
                        {canManage && parents.length > 1 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-amber-700"
                            onClick={() =>
                              setSeparateTarget({
                                memberType: 'parent',
                                memberId: p.id,
                                label: `${p.firstName} ${p.lastName}`,
                              })
                            }
                          >
                            <Scissors className="h-3.5 w-3.5 mr-1" /> Separate
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Enrolled Students */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-[#082B4C] flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-[#008C95]" />
                  Currently Enrolled Children ({enrolledStudents.length})
                </h4>
                {enrolledStudents.length === 0 ? (
                  <p className="text-xs text-[var(--color-muted)]">No active enrolled students in this family.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {enrolledStudents.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#D5E5F1] bg-[#F8FCFF] p-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="h-10 w-10">
                            <AvatarImage src={s.photographUrl || s.avatarUrl} />
                            <AvatarFallback>{s.firstName[0]}{s.lastName?.[0] || ''}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#082B4C] truncate">
                              {s.firstName} {s.lastName}
                            </p>
                            <p className="text-xs text-[#52677D]">
                              Class {s.class}-{s.section} · {s.admissionNumber || s.studentCode}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              onClose()
                              navigate(`/students/${encodeURIComponent(s.id)}`)
                            }}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                          {canManage && enrolledStudents.length + parents.length > 2 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-amber-700"
                              onClick={() =>
                                setSeparateTarget({
                                  memberType: 'student',
                                  memberId: s.id,
                                  label: `${s.firstName} ${s.lastName}`,
                                })
                              }
                            >
                              <Scissors className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Admission Pipeline & Former Students */}
              {(pipelineAdmissions.length > 0 || formerStudents.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-[#52677D]">
                      In Admission Pipeline ({pipelineAdmissions.length})
                    </h4>
                    {pipelineAdmissions.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl border border-sky-200 bg-sky-50/50 p-2.5 text-xs flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-semibold text-[#082B4C]">
                            {a.applicantFirstName} {a.applicantLastName}
                          </p>
                          <p className="text-[#52677D]">
                            {a.applicationNumber || a.enquiryId} · {a.applyingForClass}
                          </p>
                        </div>
                        <Badge variant="outline" className="capitalize bg-white">
                          {a.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                    ))}
                  </div>

                  {formerStudents.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-[#52677D]">
                        Former / Alumni Students ({formerStudents.length})
                      </h4>
                      {formerStudents.map((f) => (
                        <div
                          key={f.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs flex items-center justify-between gap-2"
                        >
                          <span className="font-medium text-slate-800">
                            {f.firstName} {f.lastName} ({f.class}-{f.section})
                          </span>
                          <Badge variant="secondary" className="capitalize">{f.status}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Campus Visit History */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-[#082B4C] flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#008C95]" />
                  Campus Visits &amp; Tours ({campusVisits.length})
                </h4>
                {campusVisits.length === 0 ? (
                  <p className="text-xs text-[var(--color-muted)]">No campus visits recorded for this family yet.</p>
                ) : (
                  <div className="space-y-2">
                    {campusVisits.map((v) => (
                      <div
                        key={v.id}
                        className="rounded-xl border border-[#D5E5F1] bg-white px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-semibold text-[#082B4C]">
                            {v.purpose.replace(/_/g, ' ')} {v.studentName ? `— ${v.studentName}` : ''}
                          </p>
                          <p className="text-[#52677D]">
                            {v.visitDate?.slice(0, 10)} at {v.visitTime}
                            {v.assignedCreName ? ` · CRE: ${v.assignedCreName}` : ''}
                            {v.meetingLocation ? ` · ${v.meetingLocation}` : ''}
                          </p>
                        </div>
                        <Badge variant="outline" className="capitalize">{v.status.replace(/_/g, ' ')}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Family Audit History */}
              {family.history && family.history.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[#52677D] flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5" /> Audit History
                  </h4>
                  <div className="max-h-36 overflow-y-auto space-y-1.5">
                    {family.history.slice(0, 8).map((h) => (
                      <div key={h.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] flex justify-between gap-2">
                        <span><strong>{h.action}:</strong> {h.detail}</span>
                        <span className="text-[var(--color-muted)] shrink-0">{h.actor}</span>
                      </div>
                    ))}
                  </div>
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

      <ScheduleParentVisitDialog
        open={scheduleVisitOpen}
        onOpenChange={setScheduleVisitOpen}
        prefill={{
          familyId: family?.id,
          parentId: primaryParent?.id,
          parentName: primaryParent ? `${primaryParent.firstName} ${primaryParent.lastName}` : family?.familyName,
          mobile: primaryParent?.phone,
          email: primaryParent?.email,
          campus: family?.campus,
        }}
        onSaved={refreshFamily}
      />

      {/* Link Member Modal */}
      <Dialog open={linkModalOpen} onOpenChange={setLinkModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader icon={<UserPlus className="h-5 w-5" />}>
            <DialogTitle>Link Member to Family</DialogTitle>
            <DialogDescription>
              Associate an existing student or parent with {family?.familyCode}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <Select
              value={linkType}
              onValueChange={(v) => {
                setLinkType(v as 'student' | 'parent')
                setLinkMemberId('')
              }}
            >
              <SelectTrigger label="Member Type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="student">Existing Student</SelectItem>
                <SelectItem value="parent">Existing Parent</SelectItem>
              </SelectContent>
            </Select>

            <Select value={linkMemberId || undefined} onValueChange={setLinkMemberId}>
              <SelectTrigger label={linkType === 'student' ? 'Select Student' : 'Select Parent'}>
                <SelectValue placeholder="Choose record..." />
              </SelectTrigger>
              <SelectContent>
                {linkType === 'student'
                  ? (allStudents?.data ?? []).map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.firstName} {s.lastName} ({s.admissionNumber})
                      </SelectItem>
                    ))
                  : (allParents?.data ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.firstName} {p.lastName} ({p.phone})
                      </SelectItem>
                    ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setLinkModalOpen(false)}>Cancel</Button>
            <Button type="button" isLoading={busy} disabled={!linkMemberId} onClick={() => void handleLinkMember()}>
              Link Member
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Merge Family Modal */}
      <Dialog open={mergeModalOpen} onOpenChange={setMergeModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader icon={<GitMerge className="h-5 w-5" />}>
            <DialogTitle>Merge Duplicate Family</DialogTitle>
            <DialogDescription>
              Move all parents, students, and admission links from another family record into {family?.familyCode}. This action is logged in the audit trail.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <Select value={mergeSourceId || undefined} onValueChange={setMergeSourceId}>
              <SelectTrigger label="Source Family to Merge Into This Family">
                <SelectValue placeholder="Select source family..." />
              </SelectTrigger>
              <SelectContent>
                {(allFamilies?.data ?? [])
                  .filter((f) => f.id !== familyId)
                  .map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.familyCode} — {f.familyName} ({f.childrenCount} child)
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMergeModalOpen(false)}>Cancel</Button>
            <Button type="button" isLoading={busy} disabled={!mergeSourceId} onClick={() => void handleMergeFamily()}>
              Confirm Merge
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Separate Member Confirmation */}
      <ConfirmDialog
        open={Boolean(separateTarget)}
        onOpenChange={() => setSeparateTarget(null)}
        title="Separate member into a new family?"
        description={`Move "${separateTarget?.label}" into their own independent Family ID record? Existing parent-student links outside this household remain audited.`}
        confirmLabel="Separate Member"
        isLoading={busy}
        onConfirm={() => void handleSeparateMember()}
      />
    </>
  )
}
