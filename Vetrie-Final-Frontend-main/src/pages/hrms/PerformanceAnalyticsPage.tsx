import { useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  TrendingUp,
  Users,
  Award,
  AlertTriangle,
} from 'lucide-react'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { usePerformanceAnalytics } from '@/features/hrms/hooks/usePerformanceAnalytics'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  PageLoader, SkeletonCard, AnimatedCounter,
} from '@/components/ui'

const BAND_COLORS = ['#07547B', '#00A8B5', '#10B981', '#F59E0B', '#EF4444']

function TrendIcon({ trend }: { trend: 'up' | 'flat' | 'down' }) {
  if (trend === 'up') return <ArrowUpRight className="h-4 w-4 text-green-600" />
  if (trend === 'down') return <ArrowDownRight className="h-4 w-4 text-red-600" />
  return <Minus className="h-4 w-4 text-[var(--color-muted)]" />
}

export default function PerformanceAnalyticsPage() {
  const scope = useTenantScope()
  const currentYear = String(new Date().getFullYear())
  const [cycle, setCycle] = useState(currentYear)
  const { data, isLoading } = usePerformanceAnalytics({ ...scope, cycle })

  const cycles = useMemo(() => {
    const list = data?.availableCycles?.length ? data.availableCycles : [currentYear]
    return list.includes(cycle) ? list : [cycle, ...list]
  }, [data?.availableCycles, cycle, currentYear])

  if (isLoading && !data) {
    return (
      <div className="space-y-6">
        <SkeletonCard />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      </div>
    )
  }

  if (!data) return <PageLoader />

  const kpis = [
    { label: 'Average rating', value: data.kpis.avgRating.toFixed(1), icon: Award },
    { label: 'Top performers', value: `${data.kpis.topPerformersPct}%`, icon: TrendingUp },
    { label: 'Low performers', value: `${data.kpis.lowPerformersPct}%`, icon: AlertTriangle },
    { label: 'Appraised / eligible', value: `${data.kpis.appraised} / ${data.kpis.eligible}`, icon: Users },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Performance Analytics"
        description="Department ratings, performance bands, year-on-year trend, and recommended HR actions from the appraisal cycle."
        actions={(
          <Select value={cycle} onValueChange={setCycle}>
            <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {cycles.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10">
                <kpi.icon className="h-5 w-5 text-[var(--color-primary)]" />
              </div>
              <p className="mt-4 text-2xl font-bold text-[#071C3D]">
                <AnimatedCounter value={kpi.value} />
              </p>
              <p className="text-sm text-[var(--color-muted)]">{kpi.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Average rating by department</CardTitle>
          <CardDescription>Top vs low performer mix and trend versus {data.previousCycle}</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#D8E7F3] bg-[#F4F9FD] text-left text-[11px] font-bold uppercase tracking-wider text-[#425D78]">
                <th className="py-3 pl-3 pr-3">Department</th>
                <th className="py-3 pr-3">Avg rating</th>
                <th className="py-3 pr-3">Top performers %</th>
                <th className="py-3 pr-3">Low performers %</th>
                <th className="py-3 pr-3">Trend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F1F8]">
              {(data.departments ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 pl-3 text-[#4B6580]">No appraisals recorded for this cycle yet.</td>
                </tr>
              ) : data.departments.map((row) => (
                <tr key={row.department} className="hover:bg-[#EBF7FC]/80 transition-colors">
                  <td className="py-3 pl-3 pr-3 font-semibold text-[#071C3D]">{row.department}</td>
                  <td className="py-3 pr-3">{row.avgRating.toFixed(1)}</td>
                  <td className="py-3 pr-3">{row.topPerformersPct}%</td>
                  <td className="py-3 pr-3">{row.lowPerformersPct}%</td>
                  <td className="py-3 pr-3">
                    <span className="inline-flex items-center gap-1 capitalize">
                      <TrendIcon trend={row.trend} />
                      {row.trend}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Distribution of performance bands</CardTitle>
            <CardDescription>Staff counted in each rating band</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.bandDistribution} dataKey="count" nameKey="band" cx="50%" cy="50%" outerRadius={90}>
                  {data.bandDistribution.map((entry, i) => (
                    <Cell key={entry.band} fill={BAND_COLORS[i % BAND_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-card)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '12px',
                  }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Year-on-year trend</CardTitle>
            <CardDescription>School average rating by cycle</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.yearOnYear}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="cycle" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 5]} tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-card)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '12px',
                  }}
                />
                <Area type="monotone" dataKey="avgRating" stroke="var(--color-primary)" fill="var(--color-primary)" fillOpacity={0.15} name="Avg rating" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top vs low performer ratio</CardTitle>
            <CardDescription>Percent of appraised staff by department</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.topVsLowByDepartment}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-card)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '12px',
                  }}
                />
                <Legend />
                <Bar dataKey="top" fill="#16A34A" radius={[4, 4, 0, 0]} name="Top %" />
                <Bar dataKey="low" fill="#EF4444" radius={[4, 4, 0, 0]} name="Low %" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Attrition vs performance</CardTitle>
            <CardDescription>
              {data.attrition.exited} staff exited in this cycle, grouped by last appraisal band
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.attrition.byBand}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="band" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={70} />
                <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-card)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '12px',
                  }}
                />
                <Bar dataKey="count" fill="var(--color-chart-1, #00A8B5)" radius={[6, 6, 0, 0]} name="Exits" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recommended HR actions</CardTitle>
          <CardDescription>From the rating-to-increment matrix — recommendations only, pay is not changed</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {data.hrActions.map((row) => (
              <div key={row.hrAction} className="rounded-xl border border-[var(--color-border)] p-4">
                <p className="text-2xl font-bold">{row.count}</p>
                <p className="text-sm text-[var(--color-muted)]">{row.hrAction}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appraisal cycle — {data.cycle}</CardTitle>
          <CardDescription>Composite score (KRA 80% + 360° 20%), bands, and recommended increment</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#D8E7F3] bg-[#F4F9FD] text-left text-[11px] font-bold uppercase tracking-wider text-[#425D78]">
                <th className="py-3 pl-3 pr-3">Staff</th>
                <th className="py-3 pr-3">Department</th>
                <th className="py-3 pr-3">KRA</th>
                <th className="py-3 pr-3">360°</th>
                <th className="py-3 pr-3">Composite</th>
                <th className="py-3 pr-3">Band</th>
                <th className="py-3 pr-3">Increment</th>
                <th className="py-3 pr-3">HR action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F1F8]">
              {data.staff.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 pl-3 text-[#4B6580]">No staff in this cycle.</td>
                </tr>
              ) : data.staff.map((row) => (
                <tr key={row.staffId} className="hover:bg-[#EBF7FC]/80 transition-colors">
                  <td className="py-3 pl-3 pr-3">
                    <p className="font-semibold text-[#071C3D]">{row.name}</p>
                    <p className="text-xs text-[#647D98]">{row.employeeId} · {row.designation}</p>
                  </td>
                  <td className="py-3 pr-3">{row.department}</td>
                  <td className="py-3 pr-3">{row.kraScore != null ? row.kraScore.toFixed(2) : '—'}</td>
                  <td className="py-3 pr-3">{row.feedbackScore != null ? row.feedbackScore.toFixed(2) : '—'}</td>
                  <td className="py-3 pr-3 font-medium">{(row.compositeScore ?? row.rating).toFixed(2)}</td>
                  <td className="py-3 pr-3">{row.band}</td>
                  <td className="py-3 pr-3">{row.incrementPercent}%</td>
                  <td className="py-3 pr-3">{row.hrAction}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
