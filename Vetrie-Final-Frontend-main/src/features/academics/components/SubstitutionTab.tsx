import { useState } from 'react'
import {
  AlertCircle,
  Award,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  useSubstitutionCandidates,
  useSubstitutionMutations,
  useSubstitutions,
} from '../hooks/useAcademics'
import type { SubstitutionRequest, SubstitutionStatus } from '../types/timetable'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Drawer,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
} from '@/components/ui'

interface SubstitutionTabProps {
  teachers: Array<{ id: string; name: string; department?: string }>
}

const STATUS_BADGE: Record<
  SubstitutionStatus,
  { label: string; variant: 'default' | 'success' | 'warning' | 'danger' | 'outline' | 'secondary' }
> = {
  pending: { label: 'Pending Cover', variant: 'warning' },
  assigned: { label: 'Assigned', variant: 'default' },
  acknowledged: { label: 'Accepted', variant: 'secondary' },
  declined: { label: 'Declined', variant: 'danger' },
  completed: { label: 'Completed', variant: 'success' },
  cancelled: { label: 'Cancelled', variant: 'outline' },
  unassigned: { label: 'Unassigned', variant: 'warning' },
}

export function SubstitutionTab({ teachers }: SubstitutionTabProps) {
  const today = new Date().toISOString().split('T')[0]
  const [date, setDate] = useState(today)
  const [statusFilter, setStatusFilter] = useState('all')
  const [activeRequest, setActiveRequest] = useState<SubstitutionRequest | null>(null)

  const [manualOpen, setManualOpen] = useState(false)
  const [manualTeacherId, setManualTeacherId] = useState('')
  const [manualDate, setManualDate] = useState(today)
  const [manualPeriods, setManualPeriods] = useState('')
  const [manualNotes, setManualNotes] = useState('')

  const { data, isLoading, isError, refetch } = useSubstitutions({
    date,
    status: statusFilter,
  })
  const { data: candidatesData, isLoading: candidatesLoading } = useSubstitutionCandidates(
    activeRequest?.id,
  )
  const { createManual, assign } = useSubstitutionMutations()

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualTeacherId) return
    const periods = manualPeriods
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0)
    createManual.mutate(
      {
        teacherId: manualTeacherId,
        date: manualDate,
        periods: periods.length > 0 ? periods : undefined,
        notes: manualNotes.trim() || undefined,
      },
      {
        onSuccess: () => {
          setDate(manualDate)
          setManualOpen(false)
          setManualPeriods('')
          setManualNotes('')
        },
      },
    )
  }

  const kpis = data?.kpis
  const requests = data?.requests ?? []

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--color-muted)]">Absent Teachers</span>
              <UserMinus className="h-4 w-4 text-[var(--color-danger)]" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums">{kpis?.absentTeachersCount ?? 0}</p>
            <p className="text-[11px] text-[var(--color-muted)]">{kpis?.totalRequests ?? 0} affected lesson(s)</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--color-muted)]">Pending Covers</span>
              <AlertCircle className="h-4 w-4 text-[var(--color-warning)]" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums">{kpis?.pendingCount ?? 0}</p>
            <p className="text-[11px] text-[var(--color-muted)]">Awaiting assignment</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--color-muted)]">Assigned / Active</span>
              <Users className="h-4 w-4 text-[var(--color-secondary)]" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums">
              {(kpis?.assignedCount ?? 0) + (kpis?.completedCount ?? 0)}
            </p>
            <p className="text-[11px] text-[var(--color-muted)]">{kpis?.completedCount ?? 0} delivery logged</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--color-muted)]">Coverage Rate</span>
              <ClipboardCheck className="h-4 w-4 text-[var(--color-success)]" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums">{kpis?.coveragePct ?? 100}%</p>
            <p className="text-[11px] text-[var(--color-muted)]">For {date}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters & Queue */}
      <Card>
        <CardContent className="p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-44">
                <Input
                  label="Date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div className="w-44">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger label="Status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="assigned">Assigned</SelectItem>
                    <SelectItem value="acknowledged">Accepted</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button
              onClick={() => {
                setManualTeacherId(teachers[0]?.id ?? '')
                setManualDate(date)
                setManualOpen(true)
              }}
            >
              <UserPlus className="h-4 w-4 mr-2" /> Log Emergency Absence
            </Button>
          </div>

          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : isError ? (
            <div className="py-8 text-center text-sm text-[var(--color-danger)] space-y-2">
              <p>Failed to load substitution requests.</p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
            </div>
          ) : requests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--color-border)] p-10 text-center text-sm text-[var(--color-muted)]">
              No substitution cover requests for {date}. Approved staff leaves and absent staff attendance automatically populate here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted)]">
                    <th className="py-2.5 pr-3">Period</th>
                    <th className="py-2.5 pr-3">Class &amp; Subject</th>
                    <th className="py-2.5 pr-3">Absent Teacher</th>
                    <th className="py-2.5 pr-3">Source</th>
                    <th className="py-2.5 pr-3">Substitute</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((req) => {
                    const badge = STATUS_BADGE[req.status] ?? { label: req.status, variant: 'outline' as const }
                    return (
                      <tr key={req.id} className="border-b border-[var(--color-border)]/70 last:border-0">
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <div className="font-semibold">P{req.period}</div>
                          {req.startTime && (
                            <div className="text-[11px] text-[var(--color-muted)]">
                              {req.startTime}–{req.endTime}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-semibold">
                            Class {req.class}-{req.section} · {req.subject}
                          </div>
                          {req.room && (
                            <div className="text-[11px] text-[var(--color-muted)]">{req.room}</div>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <div>{req.absentTeacherName}</div>
                          {req.declineReason && (
                            <div className="text-[11px] text-[var(--color-danger)]">
                              Prev declined: {req.declineReason}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-3 capitalize">
                          <Badge variant="outline" className="text-[10px]">
                            {req.source.replace(/_/g, ' ')}
                          </Badge>
                        </td>
                        <td className="py-3 pr-3">
                          {req.substituteTeacherName ? (
                            <div>
                              <p className="font-medium">{req.substituteTeacherName}</p>
                              {req.deliveryRecord && (
                                <p className="text-[11px] text-[var(--color-success)]">
                                  {req.deliveryRecord.topicsCovered || 'Delivery logged'}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-[var(--color-muted)]">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </td>
                        <td className="py-3 text-right">
                          {req.status !== 'completed' && req.status !== 'cancelled' && (
                            <Button
                              size="sm"
                              variant={req.substituteTeacherId ? 'outline' : 'default'}
                              onClick={() => setActiveRequest(req)}
                            >
                              {req.substituteTeacherId ? 'Reassign' : 'Find Substitute'}
                            </Button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Ranked Candidates Drawer */}
      <Drawer
        open={Boolean(activeRequest)}
        onClose={() => setActiveRequest(null)}
        title="Ranked Substitute Candidates"
        description={
          activeRequest
            ? `Class ${activeRequest.class}-${activeRequest.section} · ${activeRequest.subject} (P${activeRequest.period}, ${activeRequest.date})`
            : undefined
        }
      >
        <div className="p-4 space-y-3 overflow-y-auto flex-1">
          {candidatesLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          ) : (candidatesData?.candidates ?? []).length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--color-border)] p-6 text-center text-sm text-[var(--color-muted)]">
              No free academic staff found for Period {activeRequest?.period} on {activeRequest?.date}.
            </div>
          ) : (
            (candidatesData?.candidates ?? []).map((cand, index) => (
              <div
                key={cand.teacherId}
                className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      {index === 0 && <Award className="h-4 w-4 text-[var(--color-success)]" />}
                      <span className="text-sm font-semibold">{cand.teacherName}</span>
                      <Badge variant="default" className="text-[10px]">
                        Score {cand.score}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">
                      {cand.department || 'Faculty'} · Today: {cand.todayPeriods} period(s) · This week: {cand.weeklyCovers} cover(s)
                    </p>
                  </div>
                  <Button
                    size="sm"
                    isLoading={assign.isPending}
                    onClick={() =>
                      activeRequest &&
                      assign.mutate(
                        { id: activeRequest.id, substituteTeacherId: cand.teacherId },
                        { onSuccess: () => setActiveRequest(null) },
                      )
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Assign
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {cand.reasons.map((r, i) => (
                    <Badge key={i} variant="outline" className="text-[10px] font-normal">
                      {r}
                    </Badge>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </Drawer>

      {/* Log Emergency Absence Modal */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-[var(--color-secondary)]" />
              Log Emergency Teacher Absence
            </DialogTitle>
            <DialogDescription>
              Generates substitution cover requests for all matching periods in the active timetable.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <Select value={manualTeacherId || undefined} onValueChange={setManualTeacherId}>
              <SelectTrigger label="Absent Teacher">
                <SelectValue placeholder="Select teacher" />
              </SelectTrigger>
              <SelectContent>
                {teachers.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}{t.department ? ` (${t.department})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              label="Date"
              type="date"
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
              required
            />
            <Input
              label="Specific Periods (optional)"
              placeholder="Leave blank for full day, or e.g. 1, 2, 5"
              value={manualPeriods}
              onChange={(e) => setManualPeriods(e.target.value)}
            />
            <Input
              label="Notes (optional)"
              placeholder="e.g. Called in sick before morning assembly"
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setManualOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={createManual.isPending}>
                Create Cover Requests
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
