import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Calendar,
  ExternalLink,
  Heart,
  Link2,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Star,
  Unlink,
  UserPlus,
  Users,
} from 'lucide-react'
import type { Parent, ParentLinkedStudent, ParentRelation } from '../types/parent'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import {
  useParentLinkChildMutations,
  useParentProfile,
  useStudents,
} from '../hooks/useSchool'
import { FamilyDetailDialog } from './FamilyDetailDialog'
import { ScheduleParentVisitDialog } from './ScheduleParentVisitDialog'
import { ParentStatusBadge } from './StatusBadges'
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
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'

interface ParentProfileDialogProps {
  parentId: string | null
  onClose: () => void
  onEditParent?: (parent: Parent) => void
}

export function ParentProfileDialog({
  parentId,
  onClose,
  onEditParent,
}: ParentProfileDialogProps) {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const canUpdate = can('parent.update') || can('*.*')
  const { data, isLoading, isError, refetch } = useParentProfile(parentId)
  const { linkStudent, updateRelationship, unlinkStudent } = useParentLinkChildMutations()

  const parent = data?.parent
  const children = data?.children ?? []
  const family = data?.family
  const campusVisits = data?.campusVisits ?? []
  const communications = data?.communicationHistory ?? []

  const [tab, setTab] = useState<'overview' | 'children' | 'family' | 'visits' | 'comms'>('overview')
  const [linkOpen, setLinkOpen] = useState(false)
  const [studentSearch, setStudentSearch] = useState('')
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [linkRelation, setLinkRelation] = useState<ParentRelation>('father')
  const [linkPrimary, setLinkPrimary] = useState(false)
  const [unlinkTarget, setUnlinkTarget] = useState<ParentLinkedStudent | null>(null)
  const [scheduleVisitOpen, setScheduleVisitOpen] = useState(false)
  const [openFamilyId, setOpenFamilyId] = useState<string | null>(null)

  const { data: studentLookup } = useStudents({
    limit: 50,
    search: studentSearch.trim() || undefined,
  })

  const handleLinkStudent = () => {
    if (!parent || !selectedStudentId) return
    linkStudent.mutate(
      {
        parentId: parent.id,
        payload: {
          studentId: selectedStudentId,
          relationship: linkRelation,
          isPrimary: linkPrimary || children.length === 0,
        },
      },
      {
        onSuccess: () => {
          setLinkOpen(false)
          setSelectedStudentId('')
          void refetch()
        },
      },
    )
  }

  return (
    <>
      <Dialog open={Boolean(parentId)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader icon={<Heart className="h-5 w-5" />}>
            <DialogTitle>Parent / Guardian Profile</DialogTitle>
            <DialogDescription>
              View parent contact details, two-way linked children, family unit, campus visits, and communication logs.
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="space-y-3 py-6">
              <div className="h-20 rounded-2xl bg-[var(--color-surface-muted)] animate-pulse" />
              <div className="h-28 rounded-2xl bg-[var(--color-surface-muted)] animate-pulse" />
            </div>
          ) : isError || !parent ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
              Unable to load parent profile.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Header Card */}
              <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#CBE0EE] bg-gradient-to-br from-[#F4FAFF] to-white p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-[#082B4C]">
                      {parent.firstName} {parent.lastName}
                    </h3>
                    <Badge variant="outline" className="capitalize">
                      {parent.relation}
                    </Badge>
                    <ParentStatusBadge status={parent.status} />
                    {family && (
                      <Badge variant="secondary" className="font-mono text-[11px]">
                        {family.familyCode}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-[#52677D]">
                    Parent ID: <span className="font-mono">{parent.id}</span>
                    {parent.occupation ? ` · Occupation: ${parent.occupation}` : ''}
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
                  {onEditParent && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onClose()
                        onEditParent(parent)
                      }}
                    >
                      Edit Parent
                    </Button>
                  )}
                </div>
              </div>

              {/* Section Navigation Tabs */}
              <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-border)] pb-2">
                {[
                  { key: 'overview', label: 'Personal & Contact' },
                  { key: 'children', label: `Linked Children (${children.length})` },
                  { key: 'family', label: family ? `Family (${family.familyCode})` : 'Family Details' },
                  { key: 'visits', label: `Campus Visits (${campusVisits.length})` },
                  { key: 'comms', label: `Communications (${communications.length})` },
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

              {tab === 'overview' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl border border-[#E2EFF7] bg-white p-3.5 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#008C95]">
                      Contact Information
                    </p>
                    <p className="flex items-center gap-2 text-[#082B4C]">
                      <Phone className="h-3.5 w-3.5 text-[#008C95]" />
                      {parent.phone || '—'}
                    </p>
                    {parent.alternatePhone && (
                      <p className="text-xs text-[#52677D]">Alternate: {parent.alternatePhone}</p>
                    )}
                    <p className="flex items-center gap-2 text-[#082B4C] break-all">
                      <Mail className="h-3.5 w-3.5 text-[#008C95]" />
                      {parent.email || '—'}
                    </p>
                    {parent.emergencyContact && (
                      <p className="text-xs text-[#52677D]">Emergency: {parent.emergencyContact}</p>
                    )}
                  </div>

                  <div className="rounded-xl border border-[#E2EFF7] bg-white p-3.5 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#008C95]">
                      Personal &amp; Address
                    </p>
                    <p className="text-xs text-[#082B4C]">
                      Occupation: <strong>{parent.occupation || '—'}</strong>
                    </p>
                    <p className="text-xs text-[#52677D]">
                      {[parent.address, parent.city, parent.state, parent.pincode]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </p>
                  </div>
                </div>
              )}

              {tab === 'children' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-[#082B4C] flex items-center gap-2">
                      <Users className="h-4 w-4 text-teal-600" />
                      Linked Children ({children.length})
                    </h4>
                    {canUpdate && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setLinkRelation(parent.relation || 'father')
                            setSelectedStudentId('')
                            setLinkOpen(true)
                          }}
                        >
                          <Link2 className="h-3.5 w-3.5 mr-1.5" />
                          Link Existing Student
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            onClose()
                            navigate(`/students?action=new&parentId=${encodeURIComponent(parent.id)}`)
                          }}
                        >
                          <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                          Add New Student
                        </Button>
                      </div>
                    )}
                  </div>

                  {children.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--color-border)] p-5 text-center text-sm text-[var(--color-muted)]">
                      No students are currently linked to this parent record.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {children.map((child) => (
                        <div
                          key={child.linkId || child.studentId}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D5E5F1] bg-[#F8FCFF] p-3.5"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <Avatar className="h-10 w-10">
                              <AvatarImage src={child.photographUrl} />
                              <AvatarFallback>
                                {child.firstName?.[0]}{child.lastName?.[0]}
                              </AvatarFallback>
                            </Avatar>
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-[#082B4C]">
                                  {child.firstName} {child.lastName}
                                </span>
                                {child.isPrimary && (
                                  <Badge className="bg-teal-600 text-white text-[11px] gap-1">
                                    <Star className="h-3 w-3" /> Primary
                                  </Badge>
                                )}
                                <Badge variant={child.status === 'active' ? 'success' : 'secondary'} className="text-[11px]">
                                  {child.status}
                                </Badge>
                              </div>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#52677D]">
                                <span>
                                  ID / Adm: <strong className="text-[#082B4C]">{child.studentCode || child.admissionNumber}</strong>
                                </span>
                                {child.rollNumber && <span>Roll: {child.rollNumber}</span>}
                                <span>
                                  Class: <strong className="text-[#082B4C]">{child.class || '—'}{child.section ? ` - ${child.section}` : ''}</strong>
                                </span>
                                {child.academicYear && <span>Year: {child.academicYear}</span>}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {canUpdate && child.linkId && !child.linkId.startsWith('legacy-') && (
                              <Select
                                value={child.relationship}
                                onValueChange={(rel) =>
                                  updateRelationship.mutate({
                                    parentId: parent.id,
                                    linkId: child.linkId,
                                    payload: { relationship: rel as ParentRelation },
                                  })
                                }
                              >
                                <SelectTrigger className="h-8 w-28 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="father">Father</SelectItem>
                                  <SelectItem value="mother">Mother</SelectItem>
                                  <SelectItem value="guardian">Guardian</SelectItem>
                                  <SelectItem value="other">Other</SelectItem>
                                </SelectContent>
                              </Select>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                onClose()
                                navigate(`/students/${encodeURIComponent(child.studentId)}`)
                              }}
                            >
                              View Student Profile
                              <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                            </Button>
                            {canUpdate && child.linkId && !child.linkId.startsWith('legacy-') && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="text-rose-600 hover:bg-rose-50"
                                onClick={() => setUnlinkTarget(child)}
                              >
                                <Unlink className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'family' && (
                <div className="space-y-3">
                  {!family ? (
                    <div className="rounded-xl border border-dashed border-[var(--color-border)] p-6 text-center text-xs text-[var(--color-muted)]">
                      No confirmed Family record associated yet. Link or verify a student to initialize the family record.
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#D5E6F2] bg-[#F8FCFF] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#082B4C]">{family.familyName}</span>
                            <Badge variant="outline" className="font-mono bg-white">
                              {family.familyCode}
                            </Badge>
                          </div>
                          <p className="text-xs text-[#52677D] mt-0.5">
                            Total Children: {family.totalChildren} · Enrolled: {family.currentlyEnrolledChildren} · In Pipeline: {family.pipelineChildrenCount}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setOpenFamilyId(family.id)}
                        >
                          <Users className="h-3.5 w-3.5 mr-1.5" />
                          Open Family Profile
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {family.parents.map((p) => (
                          <div key={p.id} className="rounded-lg border border-[#E2EFF7] bg-white px-3 py-2 text-xs">
                            <p className="font-semibold text-[#082B4C]">
                              {p.firstName} {p.lastName} <span className="capitalize font-normal text-[#52677D]">({p.relation})</span>
                            </p>
                            <p className="text-[#52677D]">{p.phone} · {p.email}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'visits' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-[#082B4C]">Campus Visits &amp; Tours</h4>
                    <Button type="button" size="sm" variant="outline" onClick={() => setScheduleVisitOpen(true)}>
                      <Plus className="h-3.5 w-3.5 mr-1" /> Schedule Visit
                    </Button>
                  </div>
                  {campusVisits.length === 0 ? (
                    <p className="text-xs text-[var(--color-muted)]">No scheduled or completed campus visits recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {campusVisits.map((v) => (
                        <div key={v.id} className="rounded-xl border border-[#D5E5F1] bg-white p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#082B4C]">{v.title}</p>
                            <p className="text-[#52677D]">
                              {v.visitDate?.slice(0, 10)} · {v.visitTime}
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
              )}

              {tab === 'comms' && (
                <div className="space-y-2">
                  {communications.length === 0 ? (
                    <p className="text-xs text-[var(--color-muted)] py-4 text-center">No communication logs recorded yet.</p>
                  ) : (
                    communications.map((c) => (
                      <div key={c.id} className="rounded-xl border border-[#E2EFF7] bg-white p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#082B4C] capitalize">
                            <MessageSquare className="h-3.5 w-3.5 text-[#008C95]" />
                            {c.channel} {c.studentName ? `(${c.studentName})` : ''}
                          </span>
                          <span className="text-[var(--color-muted)]">{c.date?.slice(0, 10)}</span>
                        </div>
                        <p className="text-[#52677D]">{c.summary}</p>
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

      {/* Link Existing Student Popup */}
      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader icon={<Link2 className="h-5 w-5" />}>
            <DialogTitle>Link Existing Student</DialogTitle>
            <DialogDescription>
              Connect a student to {parent?.firstName} {parent?.lastName}. This updates both Student Profile and Family Directory.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <Input
              label="Search Student"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Name or Admission Number..."
            />
            <Select value={selectedStudentId || undefined} onValueChange={setSelectedStudentId}>
              <SelectTrigger label="Select Student">
                <SelectValue placeholder="Choose student..." />
              </SelectTrigger>
              <SelectContent>
                {(studentLookup?.data ?? [])
                  .filter((s) => !children.some((c) => c.studentId === s.id))
                  .map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.firstName} {s.lastName} — {s.class}-{s.section} ({s.admissionNumber})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Select value={linkRelation} onValueChange={(v) => setLinkRelation(v as ParentRelation)}>
              <SelectTrigger label="Relationship">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="father">Father</SelectItem>
                <SelectItem value="mother">Mother</SelectItem>
                <SelectItem value="guardian">Guardian</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-xs font-medium text-[#082B4C] cursor-pointer">
              <input
                type="checkbox"
                checked={linkPrimary}
                onChange={(e) => setLinkPrimary(e.target.checked)}
              />
              Set as Primary Contact for this student
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setLinkOpen(false)}>Cancel</Button>
            <Button
              type="button"
              isLoading={linkStudent.isPending}
              disabled={!selectedStudentId}
              onClick={handleLinkStudent}
            >
              Link Student
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(unlinkTarget)}
        onOpenChange={() => setUnlinkTarget(null)}
        title="Unlink child from parent?"
        description={`Are you sure you want to unlink "${unlinkTarget?.firstName} ${unlinkTarget?.lastName}" from ${parent?.firstName} ${parent?.lastName}? The student record will not be deleted.`}
        confirmLabel="Unlink Child"
        variant="destructive"
        isLoading={unlinkStudent.isPending}
        onConfirm={() => {
          if (!parent || !unlinkTarget) return
          unlinkStudent.mutate(
            { parentId: parent.id, linkId: unlinkTarget.linkId },
            {
              onSuccess: () => {
                setUnlinkTarget(null)
                void refetch()
              },
            },
          )
        }}
      />

      <ScheduleParentVisitDialog
        open={scheduleVisitOpen}
        onOpenChange={setScheduleVisitOpen}
        prefill={{
          parentId: parent?.id,
          familyId: family?.id,
          parentName: parent ? `${parent.firstName} ${parent.lastName}` : undefined,
          mobile: parent?.phone,
          email: parent?.email,
          studentName: children[0] ? `${children[0].firstName} ${children[0].lastName}` : undefined,
          interestedClass: children[0]?.class,
        }}
        onSaved={() => void refetch()}
      />

      <FamilyDetailDialog
        familyId={openFamilyId}
        onClose={() => setOpenFamilyId(null)}
        canManage={canUpdate}
      />
    </>
  )
}
