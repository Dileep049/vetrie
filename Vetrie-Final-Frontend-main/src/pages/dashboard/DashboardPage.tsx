import { Link } from 'react-router-dom'
import {
  Users,
  GraduationCap,
  IndianRupee,
  ClipboardCheck,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  WandSparkles,
} from 'lucide-react'
import { motion } from 'framer-motion'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useDashboard } from '@/features/dashboard/hooks/useDashboard'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useSetupState } from '@/features/setup/hooks/useSetupData'
import { TodayScheduleCard } from '@/features/academics/components/TodayScheduleCard'
import { ROLE_LABELS } from '@/constants/roles'
import type { UserRole } from '@/types/auth'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, Badge, Button, PageLoader, SkeletonCard } from '@/components/ui'

const iconMap = {
  GraduationCap,
  Users,
  IndianRupee,
  ClipboardCheck,
  UserPlus: GraduationCap,
}

const STAT_FALLBACK_PATHS: Record<string, string> = {
  students: '/students',
  staff: '/staff',
  admissions: '/admissions',
  attendance: '/attendance',
  fees: '/fees',
  revenue: '/accounts',
}

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
}

const item = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { can } = usePermissions()
  const role = (user?.role ?? 'admin') as UserRole
  const isSetupOwner = role === 'admin' || role === 'principal'
  const { data: setupState } = useSetupState(isSetupOwner)
  const { data, isLoading } = useDashboard(role, user?.schoolName)

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonCard />
        <div className="grid gap-4 grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      </div>
    )
  }

  if (!data) return <PageLoader />

  const visibleStats = data.stats.filter((s) => !s.permission || can(s.permission))
  const visibleActions = data.quickActions.filter((a) => !a.permission || can(a.permission))
  const showCharts = can('reports.read') || can('fees.read') || role === 'admin' || role === 'super_admin'
  const showSetupBanner =
    isSetupOwner &&
    (setupState ? !setupState.isSetupCompleted && setupState.status !== 'completed' : user?.isSetupCompleted === false)
  const setupSteps = setupState?.steps.filter((s) => s.enabled && s.id !== 'review') ?? []
  const setupDoneCount = setupSteps.filter((s) => s.state === 'done' || s.state === 'skipped').length

  return (
    <div className="space-y-6">
      {showSetupBanner && (
        <Card className="border-[var(--color-primary)]/50 bg-gradient-to-r from-[var(--color-sidebar)] to-[#0B2E2C] text-white shadow-md">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary)]/15 text-[var(--color-primary)]">
                <WandSparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">Complete School Setup</h2>
                <p className="mt-0.5 text-sm text-white/75">
                  Finish configuring your divisions, academic year, classes, curriculum, workload, and timetable.
                  {setupSteps.length > 0 && ` (${setupDoneCount} of ${setupSteps.length} steps completed)`}
                </p>
              </div>
            </div>
            <Button asChild className="shrink-0 bg-[var(--color-primary)] text-[var(--color-dark)] hover:bg-[var(--color-primary)]/90">
              <Link to="/setup">
                {setupDoneCount > 0 ? 'Resume School Setup' : 'Complete School Setup'}
                <ChevronRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Good morning, {user?.firstName} 👋
          </h1>
          <p className="text-[var(--color-muted)] mt-1">
            {user?.schoolName
              ? `Here's what's happening at ${user.schoolName} today.`
              : 'Platform overview — manage your schools from here.'}
            {user?.role && user.role !== 'super_admin' && (
              <span className="ml-2 inline-flex items-center rounded-full bg-[var(--color-primary)]/10 px-2 py-0.5 text-xs font-medium text-[var(--color-secondary)]">
                {ROLE_LABELS[role]}
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {visibleActions.slice(0, 2).map((action) => (
            <Button key={action.path} variant="outline" size="sm" asChild>
              <Link to={action.path}>{action.label}</Link>
            </Button>
          ))}
          {can('reports.read') && (
            <Button size="sm" asChild>
              <Link to="/reports">
                <TrendingUp className="h-4 w-4 mr-2" />
                View Reports
              </Link>
            </Button>
          )}
        </div>
      </div>

      <motion.div variants={container} initial="hidden" animate="show" className="grid gap-3 sm:gap-4 grid-cols-2 xl:grid-cols-4">
        {visibleStats.map((stat) => {
          const Icon = iconMap[stat.icon as keyof typeof iconMap] ?? GraduationCap
          const path = stat.path ?? STAT_FALLBACK_PATHS[stat.id]
          const card = (
            <Card className="h-full hover:shadow-md hover:border-[var(--color-primary)]/30 transition-all duration-300">
              <CardContent className="p-4 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl shrink-0"
                    style={{ backgroundColor: `color-mix(in srgb, ${stat.color} 15%, transparent)` }}
                  >
                    <Icon className="h-4 w-4 sm:h-5 sm:w-5" style={{ color: stat.color }} />
                  </div>
                  <div className="flex items-center gap-1">
                    {stat.change && (
                      <div className={`flex items-center gap-0.5 text-[10px] sm:text-xs font-medium ${stat.trend === 'up' ? 'text-[var(--color-success)]' : 'text-[var(--color-danger)]'}`}>
                        {stat.trend === 'up' ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                        {stat.change}
                      </div>
                    )}
                    {path && <ChevronRight className="h-4 w-4 text-[var(--color-muted)] shrink-0" />}
                  </div>
                </div>
                <p className="mt-3 sm:mt-4 text-xl sm:text-2xl font-bold">{stat.value}</p>
                <p className="text-xs sm:text-sm text-[var(--color-muted)] line-clamp-2">{stat.label}</p>
              </CardContent>
            </Card>
          )

          return (
            <motion.div key={stat.id} variants={item}>
              {path ? (
                <Link to={path} className="block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]">
                  {card}
                </Link>
              ) : (
                card
              )}
            </motion.div>
          )
        })}
      </motion.div>

      {(role === 'teacher' || role === 'student' || role === 'hod') && (
        <TodayScheduleCard showTimetableLink />
      )}

      {showCharts && (
        <div className="grid gap-6 lg:grid-cols-3">
          <motion.div variants={item} initial="hidden" animate="show" className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Revenue & Admissions</CardTitle>
                <CardDescription>Monthly overview for the current academic year</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.revenueData}>
                      <defs>
                        <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--color-chart-1)" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="var(--color-chart-1)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                      <XAxis dataKey="month" stroke="var(--color-muted)" fontSize={12} />
                      <YAxis stroke="var(--color-muted)" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--color-card)',
                          border: '1px solid var(--color-border)',
                          borderRadius: '12px',
                        }}
                      />
                      <Area type="monotone" dataKey="revenue" stroke="var(--color-chart-1)" fill="url(#revenueGrad)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={item} initial="hidden" animate="show">
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Today&apos;s Attendance</CardTitle>
                <CardDescription>Overall school attendance</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.attendanceData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={70}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {data.attendanceData.map((entry, index) => (
                          <Cell key={index} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex justify-center gap-4 mt-2 flex-wrap">
                  {data.attendanceData.map((d) => (
                    <div key={d.name} className="flex items-center gap-1.5 text-xs">
                      <div className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
                      {d.name} ({d.value}%)
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {showCharts && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Monthly Admissions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.revenueData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="month" stroke="var(--color-muted)" fontSize={12} />
                    <YAxis stroke="var(--color-muted)" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: '12px',
                      }}
                    />
                    <Bar dataKey="admissions" fill="var(--color-chart-2)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}

        <Card className={showCharts ? '' : 'lg:col-span-3'}>
          <CardHeader>
            <CardTitle>Upcoming Events</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.upcomingEvents.map((event) => (
              <div key={event.id} className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-[var(--color-primary)]/10 text-xs font-bold text-[var(--color-secondary)]">
                  <span>{event.date.split(' ')[0]}</span>
                  <span className="text-[10px] font-normal">{event.date.split(' ')[1]}</span>
                </div>
                <div>
                  <p className="text-sm font-medium">{event.title}</p>
                  <Badge variant="outline" className="mt-1 text-[10px]">{event.type}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {visibleActions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Shortcuts based on your role permissions</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {visibleActions.map((action) => (
                <Button key={action.path} variant="outline" size="sm" asChild>
                  <Link to={action.path}>{action.label}</Link>
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
          <CardDescription>Latest updates across your school</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {data.recentActivities.map((activity) => (
              <div key={activity.id} className="flex items-center justify-between py-2 border-b border-[var(--color-border)] last:border-0">
                <div>
                  <p className="text-sm font-medium">{activity.action}</p>
                  <p className="text-xs text-[var(--color-muted)]">{activity.detail}</p>
                </div>
                <span className="text-xs text-[var(--color-muted)] whitespace-nowrap">{activity.time}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
