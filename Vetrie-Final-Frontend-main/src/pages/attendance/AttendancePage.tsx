import { useState, useEffect, useMemo } from 'react'
import { Save, Users, CheckCircle, XCircle, Clock } from 'lucide-react'
import type { AttendanceRecord, AttendanceStatus } from '@/features/academics/types/attendance'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useClassCatalog } from '@/features/school/hooks/useSchool'
import {
  useAttendanceSession,
  useAttendanceSummary,
  useAttendanceRecords,
  useAttendanceMutations,
} from '@/features/academics/hooks/useAcademics'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { AttendanceStatusBadge } from '@/features/academics/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Input, Tabs, TabsList, TabsTrigger, TabsContent,
  MobileFilters, UserAvatar,
} from '@/components/ui'

const STATUS_OPTIONS: { value: AttendanceStatus; label: string; icon: typeof CheckCircle }[] = [
  { value: 'present', label: 'Present', icon: CheckCircle },
  { value: 'absent', label: 'Absent', icon: XCircle },
  { value: 'late', label: 'Late', icon: Clock },
  { value: 'excused', label: 'Excused', icon: Users },
]

export default function AttendancePage() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const { can } = usePermissions()
  const today = new Date().toISOString().split('T')[0]
  const [tab, setTab] = useState('mark')
  const [date, setDate] = useState(today)
  const { data: catalog = [] } = useClassCatalog(scope)
  const classOptions = useMemo(() => [...new Set(catalog.map((c) => c.class))], [catalog])
  const [classFilter, setClassFilter] = useState('')
  const [sectionFilter, setSectionFilter] = useState('')
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({})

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

  const sessionScope = { ...scope, date, class: classFilter, section: sectionFilter }
  const { data: session, isLoading: sessionLoading } = useAttendanceSession(sessionScope)
  const { data: summary } = useAttendanceSummary(sessionScope)
  const { data: history, isLoading: historyLoading, isError, refetch } = useAttendanceRecords({
    ...scope, limit: 20, sortBy: 'date', sortOrder: 'desc',
  })
  const { mark } = useAttendanceMutations()

  useEffect(() => {
    if (!session) return
    const initial: Record<string, AttendanceStatus> = {}
    session.students.forEach((s) => {
      const existing = session.records.find((r) => r.studentId === s.id)
      initial[s.id] = existing?.status ?? 'present'
    })
    setMarks(initial)
  }, [session])

  const handleMarkAll = (status: AttendanceStatus) => {
    if (!session) return
    const next: Record<string, AttendanceStatus> = {}
    session.students.forEach((s) => { next[s.id] = status })
    setMarks(next)
  }

  const handleSave = () => {
    if (!session) return
    mark.mutate({
      tenantId: scope.tenantId,
      schoolId: scope.schoolId,
      date,
      class: classFilter,
      section: sectionFilter,
      markedBy: user ? `${user.firstName} ${user.lastName}` : undefined,
      records: session.students.map((s) => ({
        studentId: s.id,
        studentName: `${s.firstName} ${s.lastName}`.trim(),
        rollNumber: s.rollNumber,
        status: marks[s.id] ?? 'present',
      })),
    })
  }

  const historyColumns: TableColumn<AttendanceRecord>[] = useMemo(() => [
    { id: 'date', header: 'Date', sortable: true, cell: (row) => formatDate(row.date) },
    { id: 'student', header: 'Student', accessorKey: 'studentName', sortable: true },
    { id: 'class', header: 'Class', cell: (row) => `${row.class}-${row.section}` },
    { id: 'roll', header: 'Roll No.', accessorKey: 'rollNumber' },
    { id: 'status', header: 'Status', cell: (row) => <AttendanceStatusBadge status={row.status} /> },
    { id: 'markedBy', header: 'Marked By', accessorKey: 'markedBy' },
  ], [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance"
        description="Mark daily attendance and view history."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="mark">Mark Attendance</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="mark" className="space-y-6 mt-6">
          <Card>
            <CardContent className="p-6 space-y-6">
              <MobileFilters title="Attendance Filters" activeCount={3}>
                <Input
                  type="date"
                  label="Date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-44"
                />
                <Select value={classFilter} onValueChange={setClassFilter}>
                  <SelectTrigger className="w-28 h-9 md:mt-6"><SelectValue placeholder="Class" /></SelectTrigger>
                  <SelectContent>
                    {classOptions.map((c) => (
                      <SelectItem key={c} value={c}>Class {c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={sectionFilter} onValueChange={setSectionFilter}>
                  <SelectTrigger className="w-28 h-9 md:mt-6"><SelectValue placeholder="Section" /></SelectTrigger>
                  <SelectContent>
                    {sectionOptions.map((s) => (
                      <SelectItem key={s} value={s}>Section {s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </MobileFilters>

              {summary && summary.total > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-green-500/10 p-3 text-center">
                    <p className="text-2xl font-bold text-green-600">{summary.present}</p>
                    <p className="text-xs text-[var(--color-muted)]">Present</p>
                  </div>
                  <div className="rounded-xl bg-red-500/10 p-3 text-center">
                    <p className="text-2xl font-bold text-red-600">{summary.absent}</p>
                    <p className="text-xs text-[var(--color-muted)]">Absent</p>
                  </div>
                  <div className="rounded-xl bg-amber-500/10 p-3 text-center">
                    <p className="text-2xl font-bold text-amber-600">{summary.late}</p>
                    <p className="text-xs text-[var(--color-muted)]">Late</p>
                  </div>
                  <div className="rounded-xl bg-[var(--color-primary)]/10 p-3 text-center">
                    <p className="text-2xl font-bold text-[var(--color-primary)]">{summary.percentage}%</p>
                    <p className="text-xs text-[var(--color-muted)]">Attendance</p>
                  </div>
                </div>
              )}

              {can('attendance.create') && session && session.students.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => handleMarkAll('present')}>
                    Mark All Present
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleMarkAll('absent')}>
                    Mark All Absent
                  </Button>
                </div>
              )}

              {sessionLoading ? (
                <p className="text-sm text-[var(--color-muted)] py-8 text-center">Loading students...</p>
              ) : !session?.students.length ? (
                <p className="text-sm text-[var(--color-muted)] py-8 text-center">
                  No active students in Class {classFilter}-{sectionFilter}.
                </p>
              ) : (
                <div className="space-y-2">
                  {session.students.map((student) => (
                    <div
                      key={student.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] p-4"
                    >
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          avatarUrl={student.avatarUrl || student.photographUrl}
                          firstName={student.firstName}
                          lastName={student.lastName}
                          size="sm"
                        />
                        <div>
                          <p className="font-medium">{student.firstName} {student.lastName}</p>
                          <p className="text-xs text-[var(--color-muted)]">{student.rollNumber}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {STATUS_OPTIONS.map(({ value, label, icon: Icon }) => (
                          <Button
                            key={value}
                            size="sm"
                            variant={marks[student.id] === value ? 'default' : 'outline'}
                            disabled={!can('attendance.create')}
                            onClick={() => setMarks((m) => ({ ...m, [student.id]: value }))}
                          >
                            <Icon className="h-3.5 w-3.5 mr-1" />{label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {can('attendance.create') && session && session.students.length > 0 && (
                <Button onClick={handleSave} isLoading={mark.isPending} className="w-full sm:w-auto">
                  <Save className="h-4 w-4 mr-2" /> Save Attendance
                </Button>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-6">
          <Card>
            <CardContent className="p-6">
              <DataTable
                data={history?.data ?? []}
                columns={historyColumns}
                isLoading={historyLoading}
                isError={isError}
                onRetry={refetch}
                exportFilename="attendance-history"
                emptyTitle="No attendance records"
                emptyDescription="Mark attendance to see history here."
                renderMobileCard={(row) => (
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <p className="font-semibold">{row.studentName}</p>
                      <AttendanceStatusBadge status={row.status} />
                    </div>
                    <p className="text-sm text-[var(--color-muted)]">
                      {formatDate(row.date)} · Class {row.class}-{row.section}
                    </p>
                  </div>
                )}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
