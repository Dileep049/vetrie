import { useState, useCallback, useMemo, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Plus, Pencil, Trash2, GitBranch, Send, Lock, History, CheckCircle2,
  Printer, Search, Users, Building2, CalendarDays, LayoutGrid, BarChart3, UserCheck, Sparkles, UserRoundCheck, Check, X, ClipboardCheck,
} from 'lucide-react'
import {
  deriveWorkingDays,
  DAY_LABELS,
  type DayOfWeek,
  type SubstitutionRequest,
  type TimetableSlot,
  type TimetableVersion,
  type TimetableVersionStatus,
} from '@/features/academics/types/timetable'
import type { TableColumn } from '@/types/common'
import type { ApiError } from '@/lib/http'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaff, useClassCatalog, useClassSubjects } from '@/features/school/hooks/useSchool'
import { useBellSchedules, useCurrentYear, useRooms, useSubjects } from '@/features/setup/hooks/useSetupData'
import {
  academicsKeys,
  useMyCovers,
  useMyTimetable,
  useSubstitutionMutations,
  useTimetable,
  useTimetableAuditLogs,
  useTimetableMutations,
  useTimetableVersionMutations,
  useTimetableVersions,
} from '@/features/academics/hooks/useAcademics'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import {
  TimetableSlotFormDialog,
  type TimetableSlotSubmitData,
} from '@/features/academics/components/TimetableSlotFormDialog'
import { TimetableGrid, TimetableMobileList } from '@/features/academics/components/TimetableGrid'
import { TimetableMasterGrid } from '@/features/academics/components/TimetableMasterGrid'
import { TimetableAnalyticsPanel } from '@/features/academics/components/TimetableAnalyticsPanel'
import { TimetableGeneratorDialog } from '@/features/academics/components/TimetableGeneratorDialog'
import { SubstitutionTab } from '@/features/academics/components/SubstitutionTab'
import { CoverDeclineDialog, CoverDeliveryDialog } from '@/features/academics/components/CoverDeliveryDialog'
import { TodayScheduleCard } from '@/features/academics/components/TodayScheduleCard'
import {
  Badge, Button, Card, CardContent, Checkbox, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  MobileFilters, Tabs, TabsList, TabsTrigger, TabsContent,
} from '@/components/ui'

const MANAGER_ROLES = new Set(['super_admin', 'admin', 'principal', 'hod'])

function toMins(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : -1
}

function fromMins(total: number): string {
  const h = Math.floor(total / 60) % 24
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

const STATUS_BADGE: Record<TimetableVersionStatus, { label: string; variant: 'default' | 'success' | 'warning' | 'outline' | 'secondary' }> = {
  draft: { label: 'Draft', variant: 'warning' },
  review: { label: 'In Review', variant: 'secondary' },
  approved: { label: 'Approved', variant: 'default' },
  published: { label: 'Published', variant: 'success' },
  active: { label: 'Active', variant: 'success' },
  superseded: { label: 'Superseded', variant: 'outline' },
  archived: { label: 'Archived', variant: 'outline' },
}

export default function TimetablePage() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const { can } = usePermissions()
  const role = user?.role ?? ''
  const isManager = MANAGER_ROLES.has(role)
  const isStudentOrParent = role === 'student' || role === 'parent'
  const showPersonalCard = role === 'teacher' || role === 'student' || role === 'parent' || role === 'hod'

  const defaultTab = isManager ? 'class' : 'my'
  const [activeTab, setActiveTab] = useState<string>(defaultTab)

  useEffect(() => {
    setActiveTab(isManager ? 'class' : 'my')
  }, [isManager])

  const { year: currentYear } = useCurrentYear()
  const { data: bellSchedules = [] } = useBellSchedules()
  const { data: catalog = [] } = useClassCatalog(scope)
  const { data: rooms = [] } = useRooms()
  const { data: subjectCatalog = [] } = useSubjects()

  const { data: myTimetable, isLoading: myLoading } = useMyTimetable({}, !isManager || role === 'hod')
  const { data: myCovers = [] } = useMyCovers({}, !isStudentOrParent)
  const { acknowledge: acknowledgeCover } = useSubstitutionMutations()
  const [coverDeliveryTarget, setCoverDeliveryTarget] = useState<SubstitutionRequest | null>(null)
  const [coverDeclineTarget, setCoverDeclineTarget] = useState<SubstitutionRequest | null>(null)

  const { data: versions = [], refetch: refetchVersions } = useTimetableVersions({
    ...scope,
    academicYearId: currentYear?.id,
  })
  const qc = useQueryClient()
  const { createVersion, publishVersion } = useTimetableVersionMutations()

  const [selectedVersionId, setSelectedVersionId] = useState<string>('')
  const pendingVersionIdRef = useRef<string | null>(null)
  const [draftDialogOpen, setDraftDialogOpen] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [cloneEnabled, setCloneEnabled] = useState(true)
  const [cloneSourceId, setCloneSourceId] = useState('')
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false)
  const [auditDialogOpen, setAuditDialogOpen] = useState(false)
  const [generatorOpen, setGeneratorOpen] = useState(false)

  useEffect(() => {
    if (!versions.length) {
      if (!pendingVersionIdRef.current) setSelectedVersionId('')
      return
    }
    if (pendingVersionIdRef.current) {
      const pendingLoaded = versions.some((v) => v.id === pendingVersionIdRef.current)
      if (pendingLoaded) {
        setSelectedVersionId(pendingVersionIdRef.current)
        pendingVersionIdRef.current = null
      }
      return
    }
    const stillExists = versions.some((v) => v.id === selectedVersionId)
    if (stillExists) return
    const preferred =
      versions.find((v) => v.status === 'active' || v.status === 'published') ??
      versions.find((v) => v.status === 'draft') ??
      versions[0]
    if (preferred) setSelectedVersionId(preferred.id)
  }, [versions, selectedVersionId])

  const selectedVersion: TimetableVersion | undefined = useMemo(
    () => versions.find((v) => v.id === selectedVersionId),
    [versions, selectedVersionId],
  )

  const activeVersion = useMemo(
    () => versions.find((v) => v.status === 'active' || v.status === 'published'),
    [versions],
  )

  const activeBellSchedule = useMemo(() => {
    const yearId = selectedVersion?.academicYearId || currentYear?.id
    const forYear = yearId ? bellSchedules.filter((b) => b.academicYearId === yearId) : bellSchedules
    return forYear.find((b) => !b.divisionId) ?? forYear[0] ?? bellSchedules[0] ?? null
  }, [bellSchedules, selectedVersion, currentYear])

  const workingDays = useMemo(
    () => deriveWorkingDays(activeBellSchedule),
    [activeBellSchedule],
  )
  const lessonsPerDay = activeBellSchedule?.lessonsPerDay

  const periodTimings = useMemo(() => {
    const count = lessonsPerDay && lessonsPerDay > 0 ? lessonsPerDay : 6
    const duration = activeBellSchedule?.lessonMinutes && activeBellSchedule.lessonMinutes > 0
      ? activeBellSchedule.lessonMinutes
      : 45
    const startMins = activeBellSchedule?.dayStart ? toMins(activeBellSchedule.dayStart) : 8 * 60
    const breaks = (activeBellSchedule?.breaks ?? [])
      .map((b) => ({ start: toMins(b.start), end: toMins(b.end) }))
      .filter((b) => b.start >= 0 && b.end > b.start)
      .sort((a, b) => a.start - b.start)

    const map: Record<number, { startTime: string; endTime: string }> = {}
    let cursor = startMins >= 0 ? startMins : 8 * 60
    for (let p = 1; p <= count; p += 1) {
      for (const brk of breaks) {
        if (cursor < brk.end && cursor + duration > brk.start) {
          cursor = brk.end
        }
      }
      const end = cursor + duration
      map[p] = { startTime: fromMins(cursor), endTime: fromMins(end) }
      cursor = end + 5
    }
    return map
  }, [activeBellSchedule, lessonsPerDay])

  const isDraft = selectedVersion?.status?.toLowerCase() === 'draft'
  const canEdit = isManager && isDraft
  const isReadOnlyVersion = Boolean(selectedVersion && !isDraft)

  const classOptions = useMemo(() => [...new Set(catalog.map((c) => c.class))], [catalog])
  const [classFilter, setClassFilter] = useState('')
  const [sectionFilter, setSectionFilter] = useState('')
  const [teacherSearch, setTeacherSearch] = useState('')
  const [selectedTeacherId, setSelectedTeacherId] = useState('')
  const [roomSearch, setRoomSearch] = useState('')
  const [selectedRoomId, setSelectedRoomId] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TimetableSlot | null>(null)
  const [prefillSlotDefaults, setPrefillSlotDefaults] = useState<{
    day?: DayOfWeek
    period?: number
    startTime?: string
    endTime?: string
  } | null>(null)
  const [deleting, setDeleting] = useState<TimetableSlot | null>(null)

  useEffect(() => {
    if (!classFilter && classOptions[0]) setClassFilter(classOptions[0])
  }, [classOptions, classFilter])

  const sectionOptions = useMemo(
    () => catalog.filter((c) => c.class === classFilter).map((c) => c.section),
    [catalog, classFilter],
  )

  useEffect(() => {
    if (sectionOptions.length && !sectionOptions.includes(sectionFilter)) {
      setSectionFilter(sectionOptions[0])
    }
  }, [sectionOptions, sectionFilter])

  const versionQueryId = selectedVersion?.id

  // Fetch ALL slots for the selected version (up to 1000) so class/teacher/room/master views share fresh data
  const { data: fullVersionData, isLoading: versionSlotsLoading, isError, refetch } = useTimetable({
    ...scope,
    timetableVersionId: versionQueryId,
    academicYearId: selectedVersion?.academicYearId || currentYear?.id,
    limit: 1000,
  })

  const allVersionSlots = useMemo(() => fullVersionData?.data ?? [], [fullVersionData?.data])

  const classGridSlots = useMemo(
    () =>
      allVersionSlots.filter(
        (s) => (!classFilter || s.class === classFilter) && (!sectionFilter || s.section === sectionFilter),
      ),
    [allVersionSlots, classFilter, sectionFilter],
  )

  const { data: staffData } = useStaff({ ...scope, limit: 100, status: 'active' })
  const { data: subjectAllocations = [] } = useClassSubjects({
    ...scope,
    class: classFilter || undefined,
    section: sectionFilter || undefined,
  })
  const { data: auditLogs = [], isLoading: auditLoading } = useTimetableAuditLogs(
    auditDialogOpen ? selectedVersion?.id : null,
  )
  const { create, update, remove } = useTimetableMutations()
  const resetCreateMutation = create.reset
  const resetUpdateMutation = update.reset
  const handleClearSlotServerError = useCallback(() => {
    resetCreateMutation()
    resetUpdateMutation()
  }, [resetCreateMutation, resetUpdateMutation])

  const dialogSubjects = useMemo(
    () =>
      subjectAllocations.map((s) => ({
        subject: s.subject,
        teacherId: s.teacherId,
        teacherName: s.teacherName,
      })),
    [subjectAllocations],
  )

  const teachers = useMemo(
    () =>
      (staffData?.data ?? [])
        .filter((s) => s.staffCategory !== 'non_academic')
        .map((s) => ({
          id: s.id,
          name: `${s.firstName} ${s.lastName ?? ''}`.trim(),
          department: s.department || '',
        })),
    [staffData],
  )

  useEffect(() => {
    if (!selectedTeacherId && teachers[0]) setSelectedTeacherId(teachers[0].id)
  }, [teachers, selectedTeacherId])

  useEffect(() => {
    if (!selectedRoomId && rooms[0]) setSelectedRoomId(rooms[0].id)
  }, [rooms, selectedRoomId])

  const filteredTeacherOptions = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase()
    if (!q) return teachers
    return teachers.filter((t) => `${t.name} ${t.department}`.toLowerCase().includes(q))
  }, [teachers, teacherSearch])

  const filteredRoomOptions = useMemo(() => {
    const q = roomSearch.trim().toLowerCase()
    if (!q) return rooms
    return rooms.filter((r) => `${r.number} ${r.name ?? ''} ${r.code ?? ''} ${r.kind}`.toLowerCase().includes(q))
  }, [rooms, roomSearch])

  const teacherSlots = useMemo(
    () => (selectedTeacherId ? allVersionSlots.filter((s) => s.teacherId === selectedTeacherId) : []),
    [allVersionSlots, selectedTeacherId],
  )

  const selectedRoomObj = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId),
    [rooms, selectedRoomId],
  )

  const roomSlots = useMemo(() => {
    if (!selectedRoomObj) return []
    const label = selectedRoomObj.name
      ? `${selectedRoomObj.number} · ${selectedRoomObj.name}`
      : selectedRoomObj.number
    return allVersionSlots.filter(
      (s) =>
        s.roomId === selectedRoomObj.id ||
        (!s.roomId && s.room && (s.room === selectedRoomObj.number || s.room === label)),
    )
  }, [allVersionSlots, selectedRoomObj])

  const weeklyCapacity = workingDays.length * (lessonsPerDay || 8)

  const openNewDraftModal = useCallback(
    (sourceId?: string) => {
      const nextNum = versions.reduce((m, v) => Math.max(m, v.versionNumber || 0), 0) + 1
      const yearPrefix = currentYear?.label ? `${currentYear.label} ` : ''
      setDraftName(`${yearPrefix}Draft v${nextNum}`)
      const defaultSource = sourceId || activeVersion?.id || selectedVersion?.id || ''
      setCloneSourceId(defaultSource)
      setCloneEnabled(Boolean(defaultSource))
      setDraftDialogOpen(true)
    },
    [versions, currentYear, activeVersion, selectedVersion],
  )

  const handleCreateDraft = () => {
    createVersion.mutate(
      {
        academicYearId: currentYear?.id,
        name: draftName.trim() || undefined,
        sourceVersionId: cloneEnabled && cloneSourceId ? cloneSourceId : undefined,
      },
      {
        onSuccess: async (created) => {
          pendingVersionIdRef.current = created.id
          setSelectedVersionId(created.id)
          setDraftDialogOpen(false)
          await qc.invalidateQueries({ queryKey: [...academicsKeys.all, 'timetable-versions'] })
          await refetchVersions()
        },
      },
    )
  }

  const handlePublishDraft = () => {
    if (!selectedVersion) return
    publishVersion.mutate(
      { id: selectedVersion.id },
      { onSuccess: () => setPublishConfirmOpen(false) },
    )
  }

  const openAddSlotModal = useCallback(
    (defaults?: { day?: DayOfWeek; period?: number }) => {
      create.reset()
      update.reset()
      setEditing(null)
      const p = defaults?.period
      const timing = p ? periodTimings[p] : undefined
      setPrefillSlotDefaults(
        defaults
          ? {
              day: defaults.day,
              period: p,
              startTime: timing?.startTime,
              endTime: timing?.endTime,
            }
          : null,
      )
      setFormOpen(true)
    },
    [create, update, periodTimings],
  )

  const handleSlotClick = useCallback(
    (slot: TimetableSlot) => {
      if (canEdit) {
        create.reset()
        update.reset()
        setPrefillSlotDefaults(null)
        setEditing(slot)
        setFormOpen(true)
      }
    },
    [canEdit, create, update],
  )

  const columns: TableColumn<TimetableSlot>[] = [
    { id: 'day', header: 'Day', cell: (row) => <span className="capitalize">{DAY_LABELS[row.dayOfWeek] ?? row.dayOfWeek}</span> },
    { id: 'period', header: 'Period', accessorKey: 'period' },
    { id: 'time', header: 'Time', cell: (row) => `${row.startTime} – ${row.endTime}` },
    { id: 'subject', header: 'Subject', accessorKey: 'subject', sortable: true },
    { id: 'teacher', header: 'Teacher', accessorKey: 'teacherName' },
    { id: 'room', header: 'Room', accessorKey: 'room' },
  ]

  const activeServerError = (editing ? update.error : create.error) as ApiError | null

  const printSubtitle = useMemo(() => {
    if (activeTab === 'my') return myTimetable?.meta?.label ? `My Timetable · ${myTimetable.meta.label}` : 'My Timetable'
    if (activeTab === 'class') return `Class ${classFilter}-${sectionFilter}`
    if (activeTab === 'teacher') {
      const t = teachers.find((x) => x.id === selectedTeacherId)
      return t ? `Teacher Schedule · ${t.name}` : 'Teacher Schedule'
    }
    if (activeTab === 'room') {
      return selectedRoomObj ? `Room Schedule · ${selectedRoomObj.number}` : 'Room Schedule'
    }
    if (activeTab === 'master') return 'School Master Timetable'
    return 'Timetable Analytics'
  }, [activeTab, myTimetable, classFilter, sectionFilter, teachers, selectedTeacherId, selectedRoomObj])

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title="Timetable"
          description={
            isStudentOrParent
              ? 'Your active weekly class timetable.'
              : 'Weekly schedules, role-based grids, and workload analytics.'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="h-4 w-4 mr-2" /> Export / Print PDF
              </Button>
              {isManager && can('timetable.create') && (
                <Button variant="outline" onClick={() => setGeneratorOpen(true)}>
                  <Sparkles className="h-4 w-4 mr-2" /> Generate Timetable
                </Button>
              )}
              {isManager && can('timetable.create') && (
                <Button variant="outline" onClick={() => openNewDraftModal()}>
                  <GitBranch className="h-4 w-4 mr-2" /> New Draft
                </Button>
              )}
              {isManager && selectedVersion && !isReadOnlyVersion && (
                <Button
                  variant="secondary"
                  onClick={() => setPublishConfirmOpen(true)}
                  isLoading={publishVersion.isPending}
                >
                  <Send className="h-4 w-4 mr-2" /> Publish Draft
                </Button>
              )}
              {isDraft && canEdit && (
                <Button
                  onClick={() => openAddSlotModal()}
                >
                  <Plus className="h-4 w-4 mr-2" /> Add Slot
                </Button>
              )}
            </div>
          }
        />
      </div>

      {showPersonalCard && (
        <div className="print:hidden">
          <TodayScheduleCard />
        </div>
      )}

      {/* Version Control Bar (Managers only) */}
      {isManager && (
        <Card className="print:hidden">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                  Timetable Version
                </span>
                {versions.length > 0 ? (
                  <Select value={selectedVersionId} onValueChange={setSelectedVersionId}>
                    <SelectTrigger className="w-64 h-9">
                      <SelectValue placeholder="Select version" />
                    </SelectTrigger>
                    <SelectContent>
                      {versions.map((v) => {
                        const badge = STATUS_BADGE[v.status] ?? { label: v.status, variant: 'outline' as const }
                        return (
                          <SelectItem key={v.id} value={v.id}>
                            {v.name} ({badge.label})
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="text-sm text-[var(--color-muted)]">
                    No timetable version yet — create a Draft to begin.
                  </span>
                )}

                {selectedVersion && (
                  <Badge variant={STATUS_BADGE[selectedVersion.status]?.variant ?? 'outline'}>
                    {STATUS_BADGE[selectedVersion.status]?.label ?? selectedVersion.status}
                  </Badge>
                )}
              </div>

              {selectedVersion && (
                <div className="flex flex-wrap items-center gap-2">
                  {isDraft && canEdit && (
                    <>
                      <Button size="sm" onClick={() => openAddSlotModal()}>
                        <Plus className="h-4 w-4 mr-1.5" /> Add Slot
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setPublishConfirmOpen(true)}
                        isLoading={publishVersion.isPending}
                      >
                        <Send className="h-4 w-4 mr-1.5" /> Publish Draft
                      </Button>
                    </>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => setAuditDialogOpen(true)}>
                    <History className="h-4 w-4 mr-1.5" /> Audit Log
                  </Button>
                </div>
              )}
            </div>

            {isReadOnlyVersion && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-[var(--color-foreground)]">
                  <Lock className="h-4 w-4 shrink-0 text-[var(--color-warning)]" />
                  <span>Published timetables are read-only. Create a new Draft to make changes.</span>
                </div>
                {can('timetable.create') && (
                  <Button size="sm" variant="outline" onClick={() => openNewDraftModal(selectedVersion?.id)}>
                    <GitBranch className="h-3.5 w-3.5 mr-1.5" /> Clone to Draft
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Print-only Header */}
      <div className="hidden print:block mb-4 border-b pb-2">
        <h1 className="text-lg font-bold">{user?.schoolName || 'School Timetable'}</h1>
        <p className="text-xs text-slate-600">
          {printSubtitle}
          {selectedVersion ? ` · ${selectedVersion.name}` : ''}
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        {!isStudentOrParent && (
          <TabsList className="print:hidden flex-wrap h-auto">
            {(!isManager || role === 'hod') && (
              <TabsTrigger value="my">
                <UserCheck className="h-3.5 w-3.5 mr-1.5" /> My Timetable
              </TabsTrigger>
            )}
            <TabsTrigger value="class">
              <CalendarDays className="h-3.5 w-3.5 mr-1.5" /> By Class
            </TabsTrigger>
            {isManager && (
              <>
                <TabsTrigger value="teacher">
                  <Users className="h-3.5 w-3.5 mr-1.5" /> By Teacher
                </TabsTrigger>
                <TabsTrigger value="room">
                  <Building2 className="h-3.5 w-3.5 mr-1.5" /> By Room
                </TabsTrigger>
                <TabsTrigger value="master">
                  <LayoutGrid className="h-3.5 w-3.5 mr-1.5" /> Master Grid
                </TabsTrigger>
                <TabsTrigger value="analytics">
                  <BarChart3 className="h-3.5 w-3.5 mr-1.5" /> Analytics
                </TabsTrigger>
                <TabsTrigger value="substitutions">
                  <UserRoundCheck className="h-3.5 w-3.5 mr-1.5" /> Substitutions
                </TabsTrigger>
              </>
            )}
          </TabsList>
        )}

        {/* My Timetable Tab (Students, Parents, Teachers, HOD) */}
        <TabsContent value="my" className="timetable-print-area">
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">
                    {myTimetable?.meta?.label ? `${myTimetable.meta.label}` : 'My Weekly Timetable'}
                  </h2>
                  <p className="text-xs text-[var(--color-muted)]">
                    {myTimetable?.version
                      ? `${myTimetable.version.name} · Active Published Schedule`
                      : 'Active published schedule'}
                  </p>
                </div>
                {myTimetable && (
                  <Badge variant="outline">
                    {myTimetable.slots.length} period(s) / week
                  </Badge>
                )}
              </div>

              <div className="hidden md:block">
                <TimetableGrid
                  slots={myTimetable?.slots ?? []}
                  days={myTimetable?.workingDays?.length ? myTimetable.workingDays : workingDays}
                  lessonsPerDay={myTimetable?.bellSchedule?.lessonsPerDay ?? lessonsPerDay}
                  showClassSection={role !== 'student' && role !== 'parent'}
                  emptyMessage="No published classes assigned to your timetable yet."
                  isLoading={myLoading}
                />
              </div>
              <div className="md:hidden">
                <TimetableMobileList
                  slots={myTimetable?.slots ?? []}
                  days={myTimetable?.workingDays?.length ? myTimetable.workingDays : workingDays}
                  showClassSection={role !== 'student' && role !== 'parent'}
                />
              </div>
            </CardContent>
          </Card>

          {!isStudentOrParent && myCovers.length > 0 && (
            <Card className="mt-4 print:hidden">
              <CardContent className="p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Assigned Substitution Covers</h3>
                    <p className="text-xs text-[var(--color-muted)]">
                      Accept or decline cover assignments and log lesson delivery after teaching.
                    </p>
                  </div>
                  <Badge variant="warning">{myCovers.length} cover(s)</Badge>
                </div>
                <div className="space-y-2">
                  {myCovers.map((cover) => (
                    <div
                      key={cover.id}
                      className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[var(--color-border)] p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold">
                          {cover.date} · Period {cover.period}
                          {cover.startTime ? ` (${cover.startTime}–${cover.endTime})` : ''} · Class {cover.class}-{cover.section} ({cover.subject})
                        </p>
                        <p className="text-[var(--color-muted)]">
                          Covering for {cover.absentTeacherName}
                          {cover.room ? ` · ${cover.room}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={cover.status === 'completed' ? 'success' : cover.status === 'acknowledged' ? 'secondary' : 'warning'}>
                          {cover.status === 'acknowledged' ? 'Accepted' : cover.status}
                        </Badge>
                        {cover.status === 'assigned' && (
                          <>
                            <Button
                              size="sm"
                              className="h-7 px-2.5 text-xs"
                              isLoading={acknowledgeCover.isPending}
                              onClick={() => acknowledgeCover.mutate({ id: cover.id, action: 'accept' })}
                            >
                              <Check className="h-3.5 w-3.5 mr-1" /> Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-xs"
                              onClick={() => setCoverDeclineTarget(cover)}
                            >
                              <X className="h-3.5 w-3.5 mr-1" /> Decline
                            </Button>
                          </>
                        )}
                        {cover.status === 'acknowledged' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => setCoverDeliveryTarget(cover)}
                          >
                            <ClipboardCheck className="h-3.5 w-3.5 mr-1" /> Log Lesson Delivery
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* By Class Tab */}
        <TabsContent value="class" className="timetable-print-area">
          <Card>
            <CardContent className="p-6 space-y-6">
              <div className="print:hidden">
                <MobileFilters title="Timetable Filters" activeCount={2}>
                  <Select value={classFilter} onValueChange={setClassFilter}>
                    <SelectTrigger className="w-28 h-9"><SelectValue placeholder="Class" /></SelectTrigger>
                    <SelectContent>
                      {classOptions.map((c) => (
                        <SelectItem key={c} value={c}>Class {c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={sectionFilter} onValueChange={setSectionFilter}>
                    <SelectTrigger className="w-28 h-9"><SelectValue placeholder="Section" /></SelectTrigger>
                    <SelectContent>
                      {sectionOptions.map((s) => (
                        <SelectItem key={s} value={s}>Section {s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </MobileFilters>
              </div>

              {catalog.length === 0 && (
                <p className="text-sm text-[var(--color-muted)]">
                  No classes in catalog yet. Create them under Classes first.
                </p>
              )}

              <div className="hidden md:block">
                <TimetableGrid
                  slots={classGridSlots}
                  days={workingDays}
                  lessonsPerDay={lessonsPerDay}
                  canEdit={canEdit}
                  periodTimings={periodTimings}
                  isLoading={versionSlotsLoading}
                  onSlotClick={canEdit ? handleSlotClick : undefined}
                  onDeleteSlot={canEdit ? (slot) => setDeleting(slot) : undefined}
                  onEmptyCellClick={canEdit ? (day, period) => openAddSlotModal({ day, period }) : undefined}
                />
              </div>
              <div className="md:hidden">
                <TimetableMobileList
                  slots={classGridSlots}
                  days={workingDays}
                  canEdit={canEdit}
                  onSlotClick={canEdit ? handleSlotClick : undefined}
                  onDeleteSlot={canEdit ? (slot) => setDeleting(slot) : undefined}
                  onEmptyDayClick={canEdit ? (day) => openAddSlotModal({ day, period: 1 }) : undefined}
                />
              </div>

              <div className="print:hidden">
                <DataTable
                  data={classGridSlots}
                  columns={columns}
                  isLoading={versionSlotsLoading}
                  isError={isError}
                  onRetry={refetch}
                  searchPlaceholder="Search slots..."
                  page={1}
                  totalPages={1}
                  onPageChange={() => undefined}
                  emptyTitle="No slots"
                  emptyDescription={
                    isReadOnlyVersion
                      ? 'No slots in this published version for the selected section.'
                      : 'Add timetable slots for this class section.'
                  }
                  renderMobileCard={(row) => (
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold">{row.subject}</p>
                          <p className="text-xs text-[var(--color-muted)]">
                            {DAY_LABELS[row.dayOfWeek] ?? row.dayOfWeek} · Period {row.period}
                          </p>
                        </div>
                        {row.room && (
                          <span className="text-xs text-[var(--color-muted)]">{row.room}</span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-3 text-sm text-[var(--color-muted)]">
                        <span>{row.startTime} – {row.endTime}</span>
                        {row.teacherName && <span>{row.teacherName}</span>}
                      </div>
                    </div>
                  )}
                  rowActions={
                    canEdit
                      ? (row) => (
                          <RowActionsMenu>
                            <DropdownMenuItem
                              onClick={() => handleSlotClick(row)}
                            >
                              <Pencil className="mr-2 h-4 w-4" /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                              <Trash2 className="mr-2 h-4 w-4" /> Delete
                            </DropdownMenuItem>
                          </RowActionsMenu>
                        )
                      : undefined
                  }
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* By Teacher Tab */}
        {isManager && (
          <TabsContent value="teacher" className="timetable-print-area">
            <Card>
              <CardContent className="p-6 space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center flex-1">
                    <div className="w-full sm:w-60">
                      <Input
                        placeholder="Search teacher..."
                        leftIcon={<Search className="h-3.5 w-3.5" />}
                        value={teacherSearch}
                        onChange={(e) => setTeacherSearch(e.target.value)}
                      />
                    </div>
                    <Select value={selectedTeacherId} onValueChange={setSelectedTeacherId}>
                      <SelectTrigger className="w-full sm:w-64 h-10">
                        <SelectValue placeholder="Select teacher" />
                      </SelectTrigger>
                      <SelectContent>
                        {filteredTeacherOptions.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}{t.department ? ` (${t.department})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Badge variant="default">Teaching: {teacherSlots.length} periods/wk</Badge>
                    <Badge variant="outline">
                      Free: {Math.max(0, weeklyCapacity - teacherSlots.length)} periods
                    </Badge>
                  </div>
                </div>

                <div className="hidden md:block">
                  <TimetableGrid
                    slots={teacherSlots}
                    days={workingDays}
                    lessonsPerDay={lessonsPerDay}
                    canEdit={canEdit}
                    periodTimings={periodTimings}
                    showClassSection
                    emptyMessage="No slots scheduled for this teacher in the selected version."
                    isLoading={versionSlotsLoading}
                    onSlotClick={canEdit ? handleSlotClick : undefined}
                    onDeleteSlot={canEdit ? (slot) => setDeleting(slot) : undefined}
                    onEmptyCellClick={canEdit ? (day, period) => openAddSlotModal({ day, period }) : undefined}
                  />
                </div>
                <div className="md:hidden">
                  <TimetableMobileList
                    slots={teacherSlots}
                    days={workingDays}
                    canEdit={canEdit}
                    showClassSection
                    onSlotClick={canEdit ? handleSlotClick : undefined}
                    onDeleteSlot={canEdit ? (slot) => setDeleting(slot) : undefined}
                    onEmptyDayClick={canEdit ? (day) => openAddSlotModal({ day, period: 1 }) : undefined}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* By Room Tab */}
        {isManager && (
          <TabsContent value="room" className="timetable-print-area">
            <Card>
              <CardContent className="p-6 space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center flex-1">
                    <div className="w-full sm:w-60">
                      <Input
                        placeholder="Search room..."
                        leftIcon={<Search className="h-3.5 w-3.5" />}
                        value={roomSearch}
                        onChange={(e) => setRoomSearch(e.target.value)}
                      />
                    </div>
                    <Select value={selectedRoomId} onValueChange={setSelectedRoomId}>
                      <SelectTrigger className="w-full sm:w-64 h-10">
                        <SelectValue placeholder="Select room" />
                      </SelectTrigger>
                      <SelectContent>
                        {filteredRoomOptions.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.name ? `${r.number} · ${r.name}` : r.number}
                            {r.capacity ? ` (Cap ${r.capacity})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {selectedRoomObj && (
                    <div className="flex flex-wrap gap-2">
                      {selectedRoomObj.capacity && (
                        <Badge variant="outline">Capacity: {selectedRoomObj.capacity}</Badge>
                      )}
                      <Badge variant="default">
                        Occupied: {roomSlots.length} / {weeklyCapacity} slots
                      </Badge>
                    </div>
                  )}
                </div>

                <div className="hidden md:block">
                  <TimetableGrid
                    slots={roomSlots}
                    days={workingDays}
                    lessonsPerDay={lessonsPerDay}
                    canEdit={canEdit}
                    periodTimings={periodTimings}
                    showClassSection
                    emptyMessage="No slots scheduled in this room for the selected version."
                    isLoading={versionSlotsLoading}
                    onSlotClick={canEdit ? handleSlotClick : undefined}
                    onDeleteSlot={canEdit ? (slot) => setDeleting(slot) : undefined}
                    onEmptyCellClick={canEdit ? (day, period) => openAddSlotModal({ day, period }) : undefined}
                  />
                </div>
                <div className="md:hidden">
                  <TimetableMobileList
                    slots={roomSlots}
                    days={workingDays}
                    canEdit={canEdit}
                    showClassSection
                    onSlotClick={canEdit ? handleSlotClick : undefined}
                    onDeleteSlot={canEdit ? (slot) => setDeleting(slot) : undefined}
                    onEmptyDayClick={canEdit ? (day) => openAddSlotModal({ day, period: 1 }) : undefined}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Master Grid Tab */}
        {isManager && (
          <TabsContent value="master" className="timetable-print-area">
            <Card>
              <CardContent className="p-6">
                <TimetableMasterGrid
                  slots={allVersionSlots}
                  catalog={catalog}
                  workingDays={workingDays}
                  lessonsPerDay={lessonsPerDay}
                  isLoading={versionSlotsLoading}
                  onSlotClick={canEdit ? handleSlotClick : undefined}
                />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Analytics Tab */}
        {isManager && (
          <TabsContent value="analytics">
            <TimetableAnalyticsPanel versionId={selectedVersion?.id} />
          </TabsContent>
        )}

        {/* Substitutions Tab */}
        {isManager && (
          <TabsContent value="substitutions">
            <SubstitutionTab teachers={teachers} />
          </TabsContent>
        )}
      </Tabs>

      <TimetableSlotFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) {
            setPrefillSlotDefaults(null)
            create.reset()
            update.reset()
          }
        }}
        slot={editing}
        defaultClass={classFilter}
        defaultSection={sectionFilter}
        defaultDay={prefillSlotDefaults?.day}
        defaultPeriod={prefillSlotDefaults?.period}
        defaultStartTime={prefillSlotDefaults?.startTime}
        defaultEndTime={prefillSlotDefaults?.endTime}
        defaultTeacherId={activeTab === 'teacher' ? selectedTeacherId : undefined}
        defaultRoomId={activeTab === 'room' ? selectedRoomId : undefined}
        existingSlots={allVersionSlots}
        workingDays={workingDays}
        timetableVersionId={selectedVersion?.id}
        academicYearId={selectedVersion?.academicYearId || currentYear?.id}
        teachers={teachers}
        subjects={dialogSubjects}
        subjectCatalog={subjectCatalog}
        classCatalog={catalog}
        rooms={rooms}
        classOptions={classOptions}
        sectionOptions={sectionOptions}
        serverError={activeServerError}
        onClearServerError={handleClearSlotServerError}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData: TimetableSlotSubmitData) => {
          const payload = { ...formData, ...scope }
          if (editing) {
            update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(payload as Omit<TimetableSlot, 'id' | 'createdAt' | 'updatedAt'>, {
              onSuccess: () => setFormOpen(false),
            })
          }
        }}
      />

      {/* New Draft Version Dialog */}
      <Dialog open={draftDialogOpen} onOpenChange={setDraftDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create New Timetable Draft</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              label="Draft Version Name"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="e.g. 2026-27 Main v2"
            />
            {versions.length > 0 && (
              <div className="space-y-3 rounded-xl border border-[var(--color-border)] p-3">
                <Checkbox
                  label="Clone slots from an existing version"
                  checked={cloneEnabled}
                  onCheckedChange={(checked) => setCloneEnabled(Boolean(checked))}
                />
                {cloneEnabled && (
                  <Select value={cloneSourceId} onValueChange={setCloneSourceId}>
                    <SelectTrigger label="Source Version">
                      <SelectValue placeholder="Choose version to clone" />
                    </SelectTrigger>
                    <SelectContent>
                      {versions.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          {v.name} ({STATUS_BADGE[v.status]?.label ?? v.status})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDraftDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateDraft} isLoading={createVersion.isPending}>
              Create Draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Publish Confirmation Dialog */}
      <ConfirmDialog
        open={publishConfirmOpen}
        onOpenChange={setPublishConfirmOpen}
        title={`Publish "${selectedVersion?.name ?? 'Draft'}"?`}
        description="Publishing validates zero teacher, room, class, and bell schedule conflicts across all slots, marks this version Active, and supersedes any previously active timetable."
        confirmLabel="Publish & Activate"
        isLoading={publishVersion.isPending}
        onConfirm={handlePublishDraft}
      />

      {/* Version Audit Log Dialog */}
      <Dialog open={auditDialogOpen} onOpenChange={setAuditDialogOpen}>
        <DialogContent className="max-w-xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Audit Trail · {selectedVersion?.name}</DialogTitle>
          </DialogHeader>
          {auditLoading ? (
            <p className="text-sm text-[var(--color-muted)] py-4">Loading audit logs…</p>
          ) : auditLogs.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)] py-4">No audit events recorded for this version yet.</p>
          ) : (
            <div className="space-y-2">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[var(--color-border)] p-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                      <span className="font-semibold capitalize">{log.action.replace(/_/g, ' ')}</span>
                      <span className="text-[var(--color-muted)]">· {log.entityId}</span>
                    </div>
                    {log.reason && <p className="text-[var(--color-muted)]">{log.reason}</p>}
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--color-muted)]">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <TimetableGeneratorDialog
        open={generatorOpen}
        onOpenChange={setGeneratorOpen}
        academicYearId={currentYear?.id}
        sourceVersionId={selectedVersion?.id}
        sourceVersionName={selectedVersion?.name}
        classCatalog={catalog}
        subjectCatalog={subjectCatalog}
        teachers={teachers}
        rooms={rooms}
        onReviewDraft={async (versionId) => {
          pendingVersionIdRef.current = versionId
          setSelectedVersionId(versionId)
          setActiveTab('class')
          await qc.invalidateQueries({ queryKey: [...academicsKeys.all, 'timetable-versions'] })
          await refetchVersions()
        }}
      />

      <CoverDeliveryDialog
        open={Boolean(coverDeliveryTarget)}
        onOpenChange={(open) => { if (!open) setCoverDeliveryTarget(null) }}
        substitutionRequestId={coverDeliveryTarget?.id ?? null}
        subtitle={
          coverDeliveryTarget
            ? `Class ${coverDeliveryTarget.class}-${coverDeliveryTarget.section} · ${coverDeliveryTarget.subject} (${coverDeliveryTarget.date}, P${coverDeliveryTarget.period})`
            : undefined
        }
        initialValues={coverDeliveryTarget?.deliveryRecord ?? undefined}
      />

      <CoverDeclineDialog
        open={Boolean(coverDeclineTarget)}
        onOpenChange={(open) => { if (!open) setCoverDeclineTarget(null) }}
        substitutionRequestId={coverDeclineTarget?.id ?? null}
        subtitle={
          coverDeclineTarget
            ? `Class ${coverDeclineTarget.class}-${coverDeclineTarget.section} · ${coverDeclineTarget.subject} (${coverDeclineTarget.date}, P${coverDeclineTarget.period})`
            : undefined
        }
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete slot?"
        description="Remove this timetable slot?"
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
