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
  CalendarDays,
  Sparkles,
  Activity,
  BarChart3,
} from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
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
import {
  AnimatedCounter,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageLoader,
  SkeletonCard,
} from '@/components/ui'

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

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
}

const item = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0 },
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { can } = usePermissions()
  const reduceMotion = useReducedMotion()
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
  const setupPct = setupSteps.length > 0 ? Math.round((setupDoneCount / setupSteps.length) * 100) : 0

  return (
    <div className="space-y-6">
      {/* Gradient Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#062B55] via-[#07547B] to-[#0099A8] p-6 sm:p-8 text-white shadow-[0_22px_50px_-18px_rgba(6,43,85,0.45)]">
        {/* Decorative subtle wave & education geometry */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 220"
          className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-20"
        >
          <path
            d="M220,0 C180,80 280,140 160,220 L600,220 L600,0 Z"
            fill="#35E8F2"
          />
          <circle cx="485" cy="65" r="46" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity="0.45" />
          <circle cx="485" cy="65" r="24" fill="#FFFFFF" opacity="0.18" />
        </svg>

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7CF5FA] backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5" />
                {ROLE_LABELS[role]} Workspace
              </span>
              {user?.schoolName && (
                <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white/90 backdrop-blur-md">
                  {user.schoolName}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {getGreeting()}, {user?.firstName}
            </h1>
            <p className="mt-1.5 text-sm text-[#D8F2FA] sm:text-base">
              {user?.schoolName
                ? `Here's a live snapshot of academics, attendance, and operations at ${user.schoolName}.`
                : 'Enterprise overview — monitor tenants, schools, and platform operations.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {visibleActions.slice(0, 2).map((action) => (
              <Button
                key={action.path}
                variant="outline"
                size="sm"
                asChild
                className="border-white/30 bg-white/12 text-white hover:bg-white/22 hover:border-white/50 hover:text-white backdrop-blur-md"
              >
                <Link to={action.path}>{action.label}</Link>
              </Button>
            ))}
            {can('reports.read') && (
              <Button
                size="sm"
                asChild
                className="bg-white text-[#062B55] hover:bg-[#E5F5FC] shadow-md bg-none"
              >
                <Link to="/reports">
                  <TrendingUp className="h-4 w-4 mr-1.5 text-[#008C9E]" />
                  View Reports
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Complete School Setup Banner with Animated Progress */}
      {showSetupBanner && (
        <Card className="overflow-hidden border-[#9EDCE8] bg-gradient-to-r from-[#EBF8FC] via-white to-[#E6F7FA] shadow-md">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#062B55] to-[#00A8B5] text-white shadow-sm">
                <WandSparkles className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-[#071C3D]">Complete School Setup</h2>
                  {setupSteps.length > 0 && (
                    <Badge variant="default" className="text-[11px]">
                      {setupDoneCount} of {setupSteps.length} steps ({setupPct}%)
                    </Badge>
                  )}
                </div>
                <p className="mt-0.5 text-sm text-[#4B6580]">
                  Finish configuring your divisions, academic year, classes, curriculum, workload, and timetable.
                </p>
                {setupSteps.length > 0 && (
                  <div className="mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-[#D8EBF5]">
                    <motion.div
                      initial={reduceMotion ? false : { width: 0 }}
                      animate={{ width: `${setupPct}%` }}
                      transition={{ duration: reduceMotion ? 0 : 0.7, ease: 'easeOut' }}
                      className="h-full rounded-full bg-gradient-to-r from-[#07547B] to-[#00C9CC]"
                    />
                  </div>
                )}
              </div>
            </div>
            <Button asChild className="shrink-0">
              <Link to="/setup">
                {setupDoneCount > 0 ? 'Resume School Setup' : 'Complete School Setup'}
                <ChevronRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI Statistics Cards */}
      <motion.div
        variants={reduceMotion ? undefined : container}
        initial={reduceMotion ? false : 'hidden'}
        animate="show"
        className="grid gap-4 grid-cols-2 xl:grid-cols-4"
      >
        {visibleStats.map((stat) => {
          const Icon = iconMap[stat.icon as keyof typeof iconMap] ?? GraduationCap
          const path = stat.path ?? STAT_FALLBACK_PATHS[stat.id]
          const card = (
            <Card className="group h-full border-[#D8E7F3] bg-white hover:-translate-y-0.5 hover:border-[#79D8DF] hover:shadow-[0_14px_30px_-12px_rgba(7,84,123,0.2)] transition-all duration-200">
              <CardContent className="p-4 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl shrink-0 transition-transform duration-200 group-hover:scale-105"
                    style={{ backgroundColor: `color-mix(in srgb, ${stat.color} 14%, transparent)` }}
                  >
                    <Icon className="h-5 w-5" style={{ color: stat.color }} />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {stat.change && (
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-semibold ${
                          stat.trend === 'up'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {stat.trend === 'up' ? (
                          <ArrowUpRight className="h-3 w-3" />
                        ) : (
                          <ArrowDownRight className="h-3 w-3" />
                        )}
                        {stat.change}
                      </span>
                    )}
                    {path && (
                      <ChevronRight className="h-4 w-4 text-[#8AA3BC] transition-transform group-hover:translate-x-0.5 group-hover:text-[#07547B] shrink-0" />
                    )}
                  </div>
                </div>
                <p className="mt-4 text-xl sm:text-2xl font-bold tracking-tight text-[#071C3D]">
                  <AnimatedCounter value={stat.value} />
                </p>
                <p className="mt-0.5 text-xs sm:text-sm font-medium text-[#4B6580] line-clamp-2">
                  {stat.label}
                </p>
              </CardContent>
            </Card>
          )

          return (
            <motion.div key={stat.id} variants={reduceMotion ? undefined : item}>
              {path ? (
                <Link
                  to={path}
                  className="block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
                >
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

      {/* Analytics Charts */}
      {showCharts && (
        <div className="grid gap-6 lg:grid-cols-3">
          <motion.div
            variants={reduceMotion ? undefined : item}
            initial={reduceMotion ? false : 'hidden'}
            animate="show"
            className="lg:col-span-2"
          >
            <Card className="h-full">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E5F5FC] text-[#07547B]">
                      <TrendingUp className="h-4 w-4" />
                    </span>
                    Revenue &amp; Admissions
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Monthly overview for the current academic year
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {data.revenueData.length === 0 ? (
                  <EmptyState
                    icon={BarChart3}
                    title="No revenue records yet"
                    description="Monthly revenue and admissions trends will appear here once transactions are recorded."
                    className="py-10"
                  />
                ) : (
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.revenueData}>
                        <defs>
                          <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#00B4C2" stopOpacity={0.34} />
                            <stop offset="95%" stopColor="#00B4C2" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5EFF7" />
                        <XAxis dataKey="month" stroke="#647D98" fontSize={12} tickLine={false} axisLine={false} />
                        <YAxis stroke="#647D98" fontSize={12} tickLine={false} axisLine={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'rgba(255, 255, 255, 0.96)',
                            border: '1px solid #D5E5F1',
                            borderRadius: '14px',
                            boxShadow: '0 12px 28px -8px rgba(6, 43, 85, 0.18)',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#00A8B5"
                          fill="url(#revenueGrad)"
                          strokeWidth={2.5}
                          name="Revenue"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            variants={reduceMotion ? undefined : item}
            initial={reduceMotion ? false : 'hidden'}
            animate="show"
          >
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E5F7F5] text-[#0D9488]">
                    <ClipboardCheck className="h-4 w-4" />
                  </span>
                  Today&apos;s Attendance
                </CardTitle>
                <CardDescription>Overall school attendance</CardDescription>
              </CardHeader>
              <CardContent>
                {data.attendanceData.length === 0 ? (
                  <EmptyState
                    icon={ClipboardCheck}
                    title="No attendance marked today"
                    description="Attendance summary will appear once daily attendance is submitted."
                    className="py-8"
                  />
                ) : (
                  <>
                    <div className="h-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.attendanceData}
                            cx="50%"
                            cy="50%"
                            innerRadius={52}
                            outerRadius={74}
                            paddingAngle={4}
                            dataKey="value"
                          >
                            {data.attendanceData.map((entry, index) => (
                              <Cell key={index} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: 'rgba(255, 255, 255, 0.96)',
                              border: '1px solid #D5E5F1',
                              borderRadius: '12px',
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-3 flex flex-wrap justify-center gap-3">
                      {data.attendanceData.map((d) => (
                        <div
                          key={d.name}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5EFF7] bg-[#F7FBFE] px-2.5 py-1 text-xs font-medium text-[#071C3D]"
                        >
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
                          <span>{d.name}</span>
                          <span className="font-bold">({d.value}%)</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {showCharts && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E5F5FC] text-[#07547B]">
                  <BarChart3 className="h-4 w-4" />
                </span>
                Monthly Admissions
              </CardTitle>
              <CardDescription>New student enrollments per month</CardDescription>
            </CardHeader>
            <CardContent>
              {data.revenueData.length === 0 ? (
                <EmptyState
                  icon={GraduationCap}
                  title="No admissions chart data"
                  description="Monthly admission counts will show here as enrollments are completed."
                  className="py-8"
                />
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.revenueData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EFF7" />
                      <XAxis dataKey="month" stroke="#647D98" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis stroke="#647D98" fontSize={12} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'rgba(255, 255, 255, 0.96)',
                          border: '1px solid #D5E5F1',
                          borderRadius: '14px',
                          boxShadow: '0 12px 28px -8px rgba(6, 43, 85, 0.18)',
                        }}
                      />
                      <Bar dataKey="admissions" fill="#07547B" radius={[8, 8, 0, 0]} name="Admissions" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card className={showCharts ? '' : 'lg:col-span-3'}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E5F5FC] text-[#07547B]">
                <CalendarDays className="h-4 w-4" />
              </span>
              Upcoming Events
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {data.upcomingEvents.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No upcoming events"
                description="Scheduled school events will appear here."
                className="py-6"
              />
            ) : (
              data.upcomingEvents.map((event) => (
                <div
                  key={event.id}
                  className="flex items-start gap-3 rounded-xl border border-[#E6F1F8] bg-[#FAFCFE] p-3 transition-colors hover:border-[#BEE4F0] hover:bg-[#F1F9FD]"
                >
                  <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-br from-[#062B55] to-[#07547B] text-xs font-bold text-white shadow-xs">
                    <span>{event.date.split(' ')[0]}</span>
                    <span className="text-[10px] font-medium text-[#7CECF4]">{event.date.split(' ')[1]}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#071C3D] truncate">{event.title}</p>
                    <Badge variant="default" className="mt-1 text-[10px]">{event.type}</Badge>
                  </div>
                </div>
              ))
            )}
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
            <div className="flex flex-wrap gap-2.5">
              {visibleActions.map((action) => (
                <Button key={action.path} variant="outline" size="sm" asChild>
                  <Link to={action.path}>
                    {action.label}
                    <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                  </Link>
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E5F5FC] text-[#07547B]">
              <Activity className="h-4 w-4" />
            </span>
            Recent Activity
          </CardTitle>
          <CardDescription>Latest updates across your school</CardDescription>
        </CardHeader>
        <CardContent>
          {data.recentActivities.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No recent activity"
              description="Recent updates across your modules will appear here."
              className="py-8"
            />
          ) : (
            <div className="divide-y divide-[#E8F1F8]">
              {data.recentActivities.map((activity) => (
                <div
                  key={activity.id}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#071C3D]">{activity.action}</p>
                    <p className="text-xs text-[#4B6580]">{activity.detail}</p>
                  </div>
                  <span className="text-xs font-medium text-[#647D98] whitespace-nowrap">
                    {activity.time}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
