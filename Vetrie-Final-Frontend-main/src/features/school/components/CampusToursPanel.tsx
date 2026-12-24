import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BarChart3,
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  List,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react'
import type { TableColumn } from '@/types/common'
import type { CampusTour } from '../types/campusTour'
import type { ParentVisitRecord } from '../types/parent'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '../hooks/useTenantScope'
import {
  useAcademicMappingTeachers,
  useCampusTourDashboard,
  useCampusTourMutations,
  useCampusTours,
  useParentVisitMutations,
  useParentVisits,
} from '../hooks/useSchool'
import { TourCreationWizardDialog } from './TourCreationWizardDialog'
import { TourDetailsDialog } from './TourDetailsDialog'
import { ScheduleParentVisitDialog } from './ScheduleParentVisitDialog'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  exportToCsv,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'

interface CampusToursPanelProps {
  refreshKey?: number
}

export function CampusToursPanel({ refreshKey }: CampusToursPanelProps) {
  const { user } = useAuth()
  const { can } = usePermissions()
  const scope = useTenantScope()
  const role = String(user?.role || '').toLowerCase()
  const isParentOrStudent = role === 'parent' || role === 'student'
  const canManage =
    !isParentOrStudent &&
    (can('admissions.update') || can('admissions.create') || can('*.*') || role === 'cre' || role === 'crm')

  const [sectionTab, setSectionTab] = useState<'tours' | 'visits' | 'reports'>('tours')
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list')

  // Filters
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | 'group' | 'individual'>('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [creFilter, setCreFilter] = useState('all')
  const [search, setSearch] = useState('')

  // Modals
  const [wizardOpen, setWizardOpen] = useState(false)
  const [viewingTourId, setViewingTourId] = useState<string | null>(null)
  const [visitDialogOpen, setVisitDialogOpen] = useState(false)
  const [walkInMode, setWalkInMode] = useState(false)
  const [editingVisit, setEditingVisit] = useState<ParentVisitRecord | null>(null)

  const { data: staffData } = useAcademicMappingTeachers({})
  const staffList = staffData?.staff ?? []

  const tourQueryParams = {
    ...scope,
    limit: 50,
    type: typeFilter !== 'all' ? typeFilter : undefined,
    status: statusFilter !== 'all' ? (statusFilter as CampusTour['status']) : undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  }
  const { data: toursData, refetch: refetchTours } = useCampusTours(tourQueryParams)
  const { data: dashboardData, refetch: refetchDashboard } = useCampusTourDashboard({
    ...scope,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    assignedCre: creFilter !== 'all' ? creFilter : undefined,
    enabled: !isParentOrStudent,
  })
  const { data: visitsData, refetch: refetchVisits } = useParentVisits({
    ...scope,
    limit: 50,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    assignedCreId: creFilter !== 'all' ? creFilter : undefined,
    search: search.trim() || undefined,
  })
  const tourMutations = useCampusTourMutations()
  const visitMutations = useParentVisitMutations()

  useEffect(() => {
    if (refreshKey && refreshKey > 0) {
      void refetchTours()
      void refetchDashboard()
      void refetchVisits()
    }
  }, [refreshKey, refetchTours, refetchDashboard, refetchVisits])

  const tours = useMemo(() => {
    const list = toursData?.data ?? []
    return list.filter((t) => {
      if (creFilter !== 'all' && t.assignedCreId !== creFilter && t.assignedCreName !== creFilter) return false
      if (search.trim()) {
        const q = search.trim().toLowerCase()
        const hay = `${t.title} ${t.meetingPoint || ''} ${t.assignedCreName || ''} ${t.guideName || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [toursData?.data, creFilter, search])

  const visits = useMemo(() => visitsData?.data ?? [], [visitsData?.data])
  const summary = dashboardData?.summary ?? {
    totalCampusTours: tours.length,
    upcomingTours: tours.filter((t) => t.status === 'scheduled').length,
    scheduledIndividualVisits: visits.filter((v) => v.status === 'scheduled').length,
    confirmedVisitors: 0,
    completedVisits: 0,
    noShows: 0,
    cancelledVisits: 0,
    pendingFollowUps: 0,
    availableSeats: 0,
  }

  const calendarGroups = useMemo(() => {
    const map = new Map<string, Array<{ kind: 'tour' | 'visit'; id: string; title: string; time: string; meta: string; status: string }>>()
    for (const t of tours) {
      const key = t.visitDate?.slice(0, 10) || 'Unscheduled'
      const list = map.get(key) ?? []
      list.push({
        kind: 'tour',
        id: t.id,
        title: `${t.title} (${t.type})`,
        time: t.visitTime,
        meta: `${t.participants?.length || 0}/${t.capacity} families · Guide: ${t.guideName || 'TBD'}`,
        status: t.status,
      })
      map.set(key, list)
    }
    for (const v of visits) {
      const key = v.visitDate?.slice(0, 10) || 'Unscheduled'
      const list = map.get(key) ?? []
      list.push({
        kind: 'visit',
        id: v.id,
        title: `Individual: ${v.parentName}`,
        time: v.visitTime,
        meta: `${v.purpose.replace(/_/g, ' ')} · CRE: ${v.assignedCreName || 'Unassigned'}`,
        status: v.status,
      })
      map.set(key, list)
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  }, [tours, visits])

  // Strictly restrict sensitive internal CRE tour operations from Parent/Student portals
  if (isParentOrStudent) {
    const myVisits = visitsData?.data ?? []
    if (myVisits.length === 0) return null
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#008C95]" />
            Your Scheduled Campus Visits ({myVisits.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {myVisits.map((v) => (
            <div key={v.id} className="rounded-xl border border-[#D5E6F2] bg-[#F8FCFF] p-3 text-xs flex flex-wrap justify-between gap-2">
              <div>
                <p className="font-semibold text-[#082B4C]">{v.purpose.replace(/_/g, ' ')}</p>
                <p className="text-[#52677D]">
                  {v.visitDate?.slice(0, 10)} · {v.visitTime}
                  {v.meetingLocation ? ` · ${v.meetingLocation}` : ''}
                </p>
              </div>
              <Badge variant="outline" className="capitalize">{v.status.replace(/_/g, ' ')}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    )
  }

  const summaryCards = [
    { label: 'Total Campus Tours', value: summary.totalCampusTours, icon: Building2, tone: 'text-[#082B4C] bg-[#EDF6FA]' },
    { label: 'Upcoming Tours', value: summary.upcomingTours, icon: Calendar, tone: 'text-sky-700 bg-sky-50' },
    { label: 'Individual Visits', value: summary.scheduledIndividualVisits, icon: UserCheck, tone: 'text-[#008C95] bg-teal-50' },
    { label: 'Confirmed Visitors', value: summary.confirmedVisitors, icon: Users, tone: 'text-indigo-700 bg-indigo-50' },
    { label: 'Completed Visits', value: summary.completedVisits, icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-50' },
    { label: 'No Shows', value: summary.noShows, icon: AlertCircle, tone: 'text-amber-700 bg-amber-50' },
    { label: 'Cancelled Visits', value: summary.cancelledVisits, icon: XCircle, tone: 'text-rose-700 bg-rose-50' },
    { label: 'Pending Follow-ups', value: summary.pendingFollowUps, icon: Clock, tone: 'text-purple-700 bg-purple-50' },
    { label: 'Available Seats', value: summary.availableSeats, icon: MapPin, tone: 'text-teal-800 bg-teal-50' },
  ]

  const tourCsvColumns: TableColumn<CampusTour>[] = [
    { id: 'title', header: 'Tour Title', exportValue: (r) => r.title, cell: () => null },
    { id: 'type', header: 'Type', exportValue: (r) => r.type, cell: () => null },
    { id: 'date', header: 'Visit Date', exportValue: (r) => r.visitDate?.slice(0, 10), cell: () => null },
    { id: 'time', header: 'Time', exportValue: (r) => r.visitTime, cell: () => null },
    { id: 'cre', header: 'Assigned CRE', exportValue: (r) => r.assignedCreName || '', cell: () => null },
    { id: 'guide', header: 'Tour Guide', exportValue: (r) => r.guideName || '', cell: () => null },
    { id: 'participants', header: 'Participants', exportValue: (r) => String(r.participants?.length || 0), cell: () => null },
    { id: 'capacity', header: 'Capacity', exportValue: (r) => String(r.capacity), cell: () => null },
    { id: 'status', header: 'Status', exportValue: (r) => r.status, cell: () => null },
  ]

  const visitCsvColumns: TableColumn<ParentVisitRecord>[] = [
    { id: 'parent', header: 'Parent Name', exportValue: (r) => r.parentName, cell: () => null },
    { id: 'student', header: 'Student Name', exportValue: (r) => r.studentName || '', cell: () => null },
    { id: 'purpose', header: 'Purpose', exportValue: (r) => r.purpose, cell: () => null },
    { id: 'date', header: 'Visit Date', exportValue: (r) => r.visitDate?.slice(0, 10), cell: () => null },
    { id: 'time', header: 'Time', exportValue: (r) => r.visitTime, cell: () => null },
    { id: 'cre', header: 'CRE', exportValue: (r) => r.assignedCreName || '', cell: () => null },
    { id: 'status', header: 'Status', exportValue: (r) => r.status, cell: () => null },
  ]

  return (
    <Card className="border-[#D5E6F2]">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-5 w-5 text-[#008C95]" />
              Campus Tours &amp; Individual Parent Visits
            </CardTitle>
            <p className="text-xs text-[var(--color-muted)] mt-0.5">
              Schedule group tours, manage individual walk-ins &amp; appointments, record structured CRE feedback, and track visit-to-admission conversion.
            </p>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingVisit(null)
                  setWalkInMode(true)
                  setVisitDialogOpen(true)
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                Walk-in Visit
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingVisit(null)
                  setWalkInMode(false)
                  setVisitDialogOpen(true)
                }}
              >
                <Calendar className="h-3.5 w-3.5 mr-1.5" />
                + Schedule Individual Visit
              </Button>
              <Button type="button" size="sm" onClick={() => setWizardOpen(true)}>
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                + New Campus Tour
              </Button>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* 9 Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2.5">
          {summaryCards.map((c) => (
            <div key={c.label} className="rounded-xl border border-[#D5E6F2] bg-white p-2.5 space-y-1">
              <div className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${c.tone}`}>
                <c.icon className="h-3.5 w-3.5" />
              </div>
              <p className="text-lg font-extrabold text-[#082B4C] leading-none">{c.value}</p>
              <p className="text-[11px] font-medium text-[#52677D] leading-tight">{c.label}</p>
            </div>
          ))}
        </div>

        {/* Navigation & View Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'tours', label: `Campus Tours (${tours.length})` },
              { key: 'visits', label: `Individual Visits (${visits.length})` },
              { key: 'reports', label: 'Reports & Analytics' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSectionTab(t.key as typeof sectionTab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  sectionTab === t.key
                    ? 'bg-[#082B4C] text-white'
                    : 'bg-[var(--color-surface-subtle)] text-[#52677D] hover:text-[#082B4C]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {sectionTab === 'tours' && (
              <div className="inline-flex rounded-lg border border-[#D5E6F2] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'list' ? 'bg-[#008C95] text-white' : 'text-[#52677D]'}`}
                >
                  <List className="inline h-3.5 w-3.5 mr-1" /> List
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('calendar')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'calendar' ? 'bg-[#008C95] text-white' : 'text-[#52677D]'}`}
                >
                  <CalendarDays className="inline h-3.5 w-3.5 mr-1" /> Calendar
                </button>
              </div>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (sectionTab === 'visits') exportToCsv(visits, visitCsvColumns, 'individual-parent-visits')
                else exportToCsv(tours, tourCsvColumns, 'campus-tours')
              }}
            >
              <Download className="h-3.5 w-3.5 mr-1" /> Export
            </Button>
          </div>
        </div>

        {/* Filters */}
        {sectionTab !== 'reports' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, parent, CRE..."
              leftIcon={<Search className="h-4 w-4" />}
            />
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="Date From" />
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="Date To" />
            <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as typeof typeFilter)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Tour Types</SelectItem>
                <SelectItem value="group">Group Tours</SelectItem>
                <SelectItem value="individual">Individual Tours</SelectItem>
              </SelectContent>
            </Select>
            <Select value={creFilter} onValueChange={setCreFilter}>
              <SelectTrigger><SelectValue placeholder="All CREs" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Assigned CREs</SelectItem>
                {staffList.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex gap-2">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                size="icon"
                variant="outline"
                title="Reset Filters"
                onClick={() => {
                  setSearch('')
                  setDateFrom('')
                  setDateTo('')
                  setTypeFilter('all')
                  setStatusFilter('all')
                  setCreFilter('all')
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* Section 1: Campus Tours (List / Calendar) */}
        {sectionTab === 'tours' && viewMode === 'list' && (
          <div className="space-y-2.5">
            {tours.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBE0EE] p-6 text-center text-xs text-[var(--color-muted)]">
                No campus tours scheduled matching these filters. Click &quot;+ New Campus Tour&quot; to create one.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {tours.map((tour) => {
                  const usedVisitors = (tour.participants || [])
                    .filter((p) => !['cancelled', 'no_show', 'waitlisted'].includes(p.status || ''))
                    .reduce((s, p) => s + Math.max(1, p.visitorCount || 1), 0)
                  return (
                    <div
                      key={tour.id}
                      className="rounded-2xl border border-[#D5E6F2] bg-white p-4 space-y-2.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-sm text-[#082B4C]">{tour.title}</span>
                            <Badge variant="outline" className="text-[10px] capitalize">{tour.type}</Badge>
                          </div>
                          <p className="text-xs text-[#52677D] mt-0.5">
                            {tour.visitDate?.slice(0, 10)} · {tour.visitTime}
                            {tour.meetingPoint ? ` · ${tour.meetingPoint}` : ''}
                          </p>
                        </div>
                        <Badge
                          variant={
                            tour.status === 'completed'
                              ? 'success'
                              : tour.status === 'cancelled'
                                ? 'danger'
                                : 'secondary'
                          }
                          className="capitalize text-[11px]"
                        >
                          {tour.status}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#52677D]">
                        <span>
                          Capacity: <strong className="text-[#082B4C]">{usedVisitors}/{tour.capacity}</strong> visitors ({tour.participants?.length || 0} families)
                        </span>
                        {tour.assignedCreName && <span>CRE: {tour.assignedCreName}</span>}
                        {tour.guideName && <span>Guide: {tour.guideName}</span>}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EDF4FA]">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setViewingTourId(tour.id)}
                        >
                          <Eye className="h-3.5 w-3.5 mr-1.5" />
                          Open Tour Details
                        </Button>
                        {canManage && tour.status === 'draft' && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              tourMutations.update.mutate({ id: tour.id, data: { status: 'scheduled' } })
                            }
                          >
                            Publish / Schedule
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {sectionTab === 'tours' && viewMode === 'calendar' && (
          <div className="space-y-3">
            {calendarGroups.length === 0 ? (
              <p className="text-xs text-center py-6 text-[var(--color-muted)]">No tours or visits on calendar.</p>
            ) : (
              calendarGroups.map(([dateKey, items]) => (
                <div key={dateKey} className="rounded-2xl border border-[#D5E6F2] bg-[#F8FCFF] p-3.5 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#082B4C] flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4 text-[#008C95]" />
                    {dateKey} ({items.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {items.map((item) => (
                      <button
                        key={`${item.kind}-${item.id}`}
                        type="button"
                        onClick={() => {
                          if (item.kind === 'tour') setViewingTourId(item.id)
                          else {
                            const found = visits.find((v) => v.id === item.id)
                            if (found) {
                              setEditingVisit(found)
                              setVisitDialogOpen(true)
                            }
                          }
                        }}
                        className="text-left rounded-xl border border-[#D5E6F2] bg-white p-2.5 text-xs hover:border-[#008C95] transition-colors"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-[#082B4C] truncate">{item.title}</span>
                          <span className="text-[11px] font-mono text-[#008C95] shrink-0">{item.time}</span>
                        </div>
                        <p className="text-[11px] text-[#52677D] truncate mt-0.5">{item.meta}</p>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Section 2: Individual Parent Visits */}
        {sectionTab === 'visits' && (
          <div className="space-y-2.5">
            {visits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBE0EE] p-6 text-center text-xs text-[var(--color-muted)]">
                No individual parent visits scheduled or logged yet.
              </div>
            ) : (
              <div className="space-y-2">
                {visits.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-[#D5E6F2] bg-white p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#082B4C]">{v.parentName}</span>
                        {v.studentName && <span className="text-[#52677D]">— {v.studentName}</span>}
                        <Badge variant="outline" className="capitalize">{v.purpose.replace(/_/g, ' ')}</Badge>
                        {v.isWalkIn && <Badge variant="secondary">Walk-in</Badge>}
                        <Badge
                          variant={
                            v.status === 'completed' || v.status === 'visited'
                              ? 'success'
                              : v.status === 'cancelled' || v.status === 'no_show'
                                ? 'danger'
                                : 'outline'
                          }
                          className="capitalize"
                        >
                          {v.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      <p className="text-[#52677D]">
                        {v.visitDate?.slice(0, 10)} at {v.visitTime}
                        {v.assignedCreName ? ` · CRE: ${v.assignedCreName}` : ''}
                        {v.assignedStaffName ? ` · Staff: ${v.assignedStaffName}` : ''}
                        {v.meetingLocation ? ` · ${v.meetingLocation}` : ''}
                      </p>
                      {v.feedback && <p className="text-[#082B4C]">Feedback: {v.feedback}</p>}
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap gap-1.5">
                        {v.status === 'scheduled' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              visitMutations.update.mutate({
                                id: v.id,
                                data: { status: 'confirmed' },
                              })
                            }
                          >
                            Confirm
                          </Button>
                        )}
                        {(v.status === 'scheduled' || v.status === 'confirmed') && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              visitMutations.update.mutate({
                                id: v.id,
                                data: { status: 'checked_in', checkInTime: new Date().toTimeString().slice(0, 5) },
                              })
                            }
                          >
                            Check In
                          </Button>
                        )}
                        {v.status !== 'completed' && v.status !== 'visited' && v.status !== 'cancelled' && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              visitMutations.update.mutate({
                                id: v.id,
                                data: { status: 'completed', checkOutTime: new Date().toTimeString().slice(0, 5) },
                              })
                            }
                          >
                            Mark Completed
                          </Button>
                        )}
                        {v.status !== 'completed' && v.status !== 'visited' && v.status !== 'cancelled' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-rose-600"
                            onClick={() =>
                              visitMutations.update.mutate({
                                id: v.id,
                                data: { status: 'cancelled' },
                              })
                            }
                          >
                            Cancel
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingVisit(v)
                            setWalkInMode(v.isWalkIn)
                            setVisitDialogOpen(true)
                          }}
                        >
                          Edit / Feedback
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Section 3: Reports & Analytics */}
        {sectionTab === 'reports' && dashboardData && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="rounded-2xl border border-[#D5E6F2] bg-white p-4 space-y-2">
              <p className="font-bold text-sm text-[#082B4C] flex items-center gap-1.5">
                <BarChart3 className="h-4 w-4 text-[#008C95]" />
                Visit-to-Admission Conversion
              </p>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="rounded-xl bg-[#F5FAFD] p-3">
                  <span className="text-[#52677D]">Completed Visits (Enquiry Linked)</span>
                  <p className="text-lg font-extrabold text-[#082B4C]">
                    {dashboardData.reports.visitToAdmissionConversion.completedWithAdmissionLink}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5FAFD] p-3">
                  <span className="text-[#52677D]">Enrolled</span>
                  <p className="text-lg font-extrabold text-emerald-700">
                    {dashboardData.reports.visitToAdmissionConversion.enrolledCount}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5FAFD] p-3">
                  <span className="text-[#52677D]">Conversion Rate</span>
                  <p className="text-lg font-extrabold text-[#008C95]">
                    {dashboardData.reports.visitToAdmissionConversion.conversionRatePercent}%
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#D5E6F2] bg-white p-4 space-y-2">
              <p className="font-bold text-sm text-[#082B4C]">CRE Follow-up Performance</p>
              {dashboardData.reports.creFollowUpPerformance.length === 0 ? (
                <p className="text-[var(--color-muted)]">No CRE activity logged yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {dashboardData.reports.creFollowUpPerformance.map((c) => (
                    <div key={c.creName} className="flex items-center justify-between rounded-lg bg-[#F8FCFF] px-3 py-2">
                      <span className="font-semibold text-[#082B4C]">{c.creName}</span>
                      <span className="text-[#52677D]">
                        Handled: <strong>{c.totalHandled}</strong> · Completed: <strong>{c.completed}</strong> · Pending Follow-ups: <strong>{c.pendingFollowUps}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#D5E6F2] bg-white p-4 space-y-2">
              <p className="font-bold text-sm text-[#082B4C]">Pending CRE Follow-ups</p>
              {dashboardData.reports.pendingFollowUps.length === 0 ? (
                <p className="text-[var(--color-muted)]">No pending follow-ups.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {dashboardData.reports.pendingFollowUps.map((f) => (
                    <div key={f.id} className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2">
                      <span>
                        <strong>{f.parentName}</strong> {f.studentName ? `(${f.studentName})` : ''} · CRE: {f.creName || 'Unassigned'}
                      </span>
                      <Badge variant="outline">{f.nextFollowUpDate?.slice(0, 10)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#D5E6F2] bg-white p-4 space-y-2">
              <p className="font-bold text-sm text-[#082B4C]">Recent Visitor Feedback</p>
              {dashboardData.reports.visitorFeedback.length === 0 ? (
                <p className="text-[var(--color-muted)]">No parent feedback logged yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {dashboardData.reports.visitorFeedback.map((fb, idx) => (
                    <div key={`${fb.parentName}-${idx}`} className="rounded-lg border border-[#E2EFF7] bg-[#F8FCFF] px-3 py-2">
                      <div className="flex justify-between font-semibold text-[#082B4C]">
                        <span>{fb.parentName}</span>
                        <span className="text-[#008C95] capitalize">{fb.interestLevel || fb.source}</span>
                      </div>
                      <p className="text-[#52677D] mt-0.5">{fb.feedback}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>

      <TourCreationWizardDialog
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        onCreated={() => {
          void refetchTours()
          void refetchDashboard()
        }}
      />

      <TourDetailsDialog
        tourId={viewingTourId}
        onClose={() => setViewingTourId(null)}
        canManage={canManage}
      />

      <ScheduleParentVisitDialog
        open={visitDialogOpen}
        onOpenChange={setVisitDialogOpen}
        visit={editingVisit}
        initialWalkIn={walkInMode}
        onSaved={() => {
          void refetchVisits()
          void refetchDashboard()
        }}
      />
    </Card>
  )
}
