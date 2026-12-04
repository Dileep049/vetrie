import { AlertTriangle, Building2, CalendarCheck2, Users } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useTimetableAnalytics } from '../hooks/useAcademics'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui'

interface TimetableAnalyticsPanelProps {
  versionId?: string
}

export function TimetableAnalyticsPanel({ versionId }: TimetableAnalyticsPanelProps) {
  const { data, isLoading, isError } = useTimetableAnalytics(versionId, Boolean(versionId))

  if (!versionId) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-[var(--color-muted)]">
          Select or create a timetable version to view workload and room analytics.
        </CardContent>
      </Card>
    )
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-xl" />
      </div>
    )
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-[var(--color-danger)]">
          Failed to load timetable analytics.
        </CardContent>
      </Card>
    )
  }

  const { summary, teacherWorkload, roomUtilisation } = data
  const teacherChartData = teacherWorkload.slice(0, 15).map((t) => ({
    name: t.teacherName.split(' ').slice(0, 2).join(' '),
    Scheduled: t.scheduledPeriods,
    Expected: t.expectedWorkload,
    Duties: t.dutySlots,
  }))

  const roomChartData = roomUtilisation.slice(0, 15).map((r) => ({
    name: r.roomLabel,
    'Utilisation %': r.utilizationPct,
    Occupied: r.occupiedSlots,
  }))

  const kpis = [
    {
      label: 'Total Scheduled Slots',
      value: summary.totalScheduledSlots,
      sub: `${summary.weeklySlotsCapacity} slots/wk capacity`,
      icon: CalendarCheck2,
    },
    {
      label: 'Avg Teacher Load',
      value: `${summary.avgTeacherUtilizationPct}%`,
      sub: `${teacherWorkload.length} academic staff`,
      icon: Users,
    },
    {
      label: 'Avg Room Utilisation',
      value: `${summary.avgRoomUtilizationPct}%`,
      sub: `${roomUtilisation.length} campus rooms`,
      icon: Building2,
    },
    {
      label: 'Overloaded Staff',
      value: summary.overloadedTeachersCount,
      sub: summary.overloadedTeachersCount > 0 ? 'Exceeds expected or >85%' : 'Balanced workload',
      icon: AlertTriangle,
    },
  ]

  return (
    <div className="space-y-6">
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon
          return (
            <Card key={kpi.label}>
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--color-muted)]">{kpi.label}</span>
                  <Icon className="h-4 w-4 text-[var(--color-secondary)]" />
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums">{kpi.value}</p>
                <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">{kpi.sub}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Teacher Workload (Scheduled vs. Expected)</CardTitle>
            <CardDescription>Periods per week across active faculty</CardDescription>
          </CardHeader>
          <CardContent>
            {teacherChartData.length === 0 ? (
              <p className="py-12 text-center text-sm text-[var(--color-muted)]">
                No teacher workload data yet.
              </p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={teacherChartData} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="name" stroke="var(--color-muted)" fontSize={11} angle={-20} textAnchor="end" interval={0} height={50} />
                    <YAxis stroke="var(--color-muted)" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Scheduled" fill="var(--color-chart-2)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Expected" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Duties" fill="var(--color-chart-4)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Room Utilisation %</CardTitle>
            <CardDescription>Weekly slot occupancy per configured room</CardDescription>
          </CardHeader>
          <CardContent>
            {roomChartData.length === 0 ? (
              <p className="py-12 text-center text-sm text-[var(--color-muted)]">
                No rooms configured yet.
              </p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={roomChartData} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="name" stroke="var(--color-muted)" fontSize={11} angle={-20} textAnchor="end" interval={0} height={50} />
                    <YAxis stroke="var(--color-muted)" fontSize={11} domain={[0, 100]} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Utilisation %" fill="var(--color-chart-3)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {teacherWorkload.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Faculty Load Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted)]">
                    <th className="py-2 pr-3">Teacher</th>
                    <th className="py-2 pr-3">Department</th>
                    <th className="py-2 pr-3 text-right">Scheduled</th>
                    <th className="py-2 pr-3 text-right">Expected</th>
                    <th className="py-2 pr-3 text-right">Duties</th>
                    <th className="py-2 pr-3 text-right">Free</th>
                    <th className="py-2 text-right">Load</th>
                  </tr>
                </thead>
                <tbody>
                  {teacherWorkload.map((t) => (
                    <tr key={t.teacherId} className="border-b border-[var(--color-border)]/60 last:border-0">
                      <td className="py-2 pr-3 font-medium">{t.teacherName}</td>
                      <td className="py-2 pr-3 text-[var(--color-muted)]">{t.department || '—'}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{t.scheduledPeriods}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{t.expectedWorkload}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{t.dutySlots}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{t.freePeriods}</td>
                      <td className="py-2 text-right">
                        <Badge variant={t.isOverloaded ? 'danger' : 'outline'}>
                          {t.utilizationPct}%{t.isOverloaded ? ' · High' : ''}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
