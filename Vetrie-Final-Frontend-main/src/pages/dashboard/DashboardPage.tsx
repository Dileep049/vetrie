import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Coffee,
  Eye,
  FilePlus2,
  GraduationCap,
  Heart,
  IndianRupee,
  Pencil,
  PieChart as PieChartIcon,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  WandSparkles,
  Zap,
} from 'lucide-react'
import { APP_NAME } from '@/constants/app'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import authCampusPhoto from '@/assets/auth-campus-photo.jpg'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useDashboard } from '@/features/dashboard/hooks/useDashboard'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useSetupState } from '@/features/setup/hooks/useSetupData'
import { useAppBranding } from '@/features/setup/hooks/useSchoolBranding'
import { TodayScheduleCard } from '@/features/academics/components/TodayScheduleCard'
import { useTheme } from '@/contexts/ThemeContext'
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
  UserAvatar,
} from '@/components/ui'

const iconMap = {
  GraduationCap,
  Heart,
  Users,
  IndianRupee,
  ClipboardCheck,
  UserPlus,
}

const STAT_FALLBACK_PATHS: Record<string, string> = {
  students: '/students',
  families: '/parents?tab=families',
  staff: '/staff',
  admissions: '/admissions',
  attendance: '/attendance',
  fees: '/fees',
  revenue: '/accounts',
}

const STAT_THEMES: Record<string, { cardBg: string; iconBg: string; iconColor: string; pillBg: string }> = {
  students: {
    cardBg: 'bg-[var(--color-card)] border-[var(--color-primary-border)]',
    iconBg: 'bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)]',
    iconColor: 'var(--color-primary)',
    pillBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
  families: {
    cardBg: 'bg-[var(--color-card)] border-[var(--color-border)]',
    iconBg: 'bg-sky-500/10 border border-sky-500/20',
    iconColor: '#0284C7',
    pillBg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
  },
  staff: {
    cardBg: 'bg-[var(--color-card)] border-[var(--color-border)]',
    iconBg: 'bg-indigo-500/10 border border-indigo-500/20',
    iconColor: '#6366F1',
    pillBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
  admissions: {
    cardBg: 'bg-[var(--color-card)] border-[var(--color-border)]',
    iconBg: 'bg-amber-500/10 border border-amber-500/20',
    iconColor: '#D97706',
    pillBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
  attendance: {
    cardBg: 'bg-[var(--color-card)] border-[var(--color-border)]',
    iconBg: 'bg-emerald-500/10 border border-emerald-500/20',
    iconColor: '#059669',
    pillBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
}

const QUICK_ACTION_STYLES = [
  { icon: Users, bg: 'border-[var(--color-primary-border)] bg-[var(--color-surface-subtle)]', iconBg: 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]' },
  { icon: UserCheck, bg: 'border-[var(--color-border)] bg-[var(--color-surface-subtle)]', iconBg: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400' },
  { icon: FilePlus2, bg: 'border-[var(--color-border)] bg-[var(--color-surface-subtle)]', iconBg: 'bg-amber-500/12 text-amber-600 dark:text-amber-400' },
  { icon: ClipboardCheck, bg: 'border-[var(--color-border)] bg-[var(--color-surface-subtle)]', iconBg: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400' },
  { icon: Calendar, bg: 'border-[var(--color-border)] bg-[var(--color-surface-subtle)]', iconBg: 'bg-pink-500/12 text-pink-600 dark:text-pink-400' },
  { icon: Award, bg: 'border-[var(--color-primary-border)] bg-[var(--color-surface-subtle)]', iconBg: 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]' },
]

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good Morning'
  if (hour < 17) return 'Good Afternoon'
  return 'Good Evening'
}

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.05 } },
}

const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0 },
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { theme: activeTheme } = useTheme()
  const { can } = usePermissions()
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const role = (user?.role ?? 'admin') as UserRole
  const isSetupOwner = role === 'admin' || role === 'principal'
  const { data: setupState } = useSetupState(isSetupOwner)
  const { branding } = useAppBranding()
  const activeSchoolName = role === 'super_admin' ? undefined : branding?.schoolName?.trim() || user?.schoolName?.trim()
  const { data, isLoading } = useDashboard(role, activeSchoolName)

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
        <SkeletonCard />
      </div>
    )
  }

  if (!data) return <PageLoader />

  const visibleStats = data.stats.filter((s) => !s.permission || can(s.permission))
  const visibleActions = data.quickActions.filter((a) => !a.permission || can(a.permission))
  const showAnalytics = can('reports.read') || can('fees.read') || role === 'admin' || role === 'super_admin' || role === 'principal'
  const showSetupBanner =
    isSetupOwner &&
    (setupState ? !setupState.isSetupCompleted && setupState.status !== 'completed' : user?.isSetupCompleted === false)
  const setupSteps = setupState?.steps.filter((s) => s.enabled && s.id !== 'review') ?? []
  const setupDoneCount = setupSteps.filter((s) => s.state === 'done' || s.state === 'skipped').length
  const setupPct = setupSteps.length > 0 ? Math.round((setupDoneCount / setupSteps.length) * 100) : 0

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  const studentDist = data.studentDistribution ?? []
  const totalDistStudents = studentDist.reduce((acc, s) => acc + s.count, 0)
  const attendanceBars = data.attendanceOverview ?? []
  const examStatus = data.examStatus ?? { upcoming: 0, ongoing: 0, completed: 0 }
  const recentStudents = data.recentStudents ?? []
  const todaySchedule = data.todaySchedule ?? []

  return (
    <div className="space-y-5">
      {/* Top Greeting & Date/Year Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)] sm:text-[26px]">
            {getGreeting()}, {user?.firstName} 👋
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-muted)]">
            {activeSchoolName
              ? `Here's what's happening at ${activeSchoolName} today.`
              : `Here's what's happening at ${APP_NAME} today.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-3.5 py-2 text-xs font-semibold text-[var(--color-foreground)] shadow-[var(--shadow-sm)]">
            <CalendarDays className="h-4 w-4 text-[var(--color-primary)]" />
            <span>{todayFormatted}</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-3.5 py-2 text-xs font-semibold text-[var(--color-foreground)] shadow-[var(--shadow-sm)]">
            <span>Academic Year: {data.academicYearLabel ?? '2026 – 2027'}</span>
          </div>
        </div>
      </div>

      {/* Complete School Setup Progress Banner */}
      {showSetupBanner && (
        <Card className="overflow-hidden border-[var(--color-primary-border)] bg-[var(--color-card)] shadow-[var(--shadow-md)]">
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex flex-1 items-start gap-3.5">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[var(--color-primary-foreground)] shadow-sm"
                style={{ background: 'var(--color-brand-gradient-active)' }}
              >
                <WandSparkles className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-[var(--color-foreground)]">Complete School Setup</h2>
                  {setupSteps.length > 0 && (
                    <Badge variant="default" className="text-[11px]">
                      {setupDoneCount} of {setupSteps.length} steps ({setupPct}%)
                    </Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs sm:text-sm text-[var(--color-muted)]">
                  Finish configuring your divisions, academic year, classes, curriculum, workload, and timetable.
                </p>
                {setupSteps.length > 0 && (
                  <div className="mt-2.5 h-2 w-full max-w-md overflow-hidden rounded-full bg-[var(--color-primary-soft)]">
                    <motion.div
                      initial={reduceMotion ? false : { width: 0 }}
                      animate={{ width: `${setupPct}%` }}
                      transition={{ duration: reduceMotion ? 0 : 0.7, ease: 'easeOut' }}
                      className="h-full rounded-full"
                      style={{ background: 'var(--color-brand-gradient-r)' }}
                    />
                  </div>
                )}
              </div>
            </div>
            <Button asChild size="sm" className="shrink-0">
              <Link to="/setup">
                {setupDoneCount > 0 ? 'Resume School Setup' : 'Complete School Setup'}
                <ChevronRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Row 1: 4 Colorful Statistics Cards */}
      <motion.div
        variants={reduceMotion ? undefined : container}
        initial={reduceMotion ? false : 'hidden'}
        animate="show"
        className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
      >
        {visibleStats.map((stat) => {
          const Icon = iconMap[stat.icon as keyof typeof iconMap] ?? GraduationCap
          const path = stat.path ?? STAT_FALLBACK_PATHS[stat.id]
          const theme = STAT_THEMES[stat.id] ?? {
            cardBg: 'bg-[var(--color-card)] border-[var(--color-border)]',
            iconBg: 'bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)]',
            iconColor: 'var(--color-primary)',
            pillBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
          }

          const card = (
            <Card
              className={`group h-full transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] ${theme.cardBg}`}
            >
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105 ${theme.iconBg}`}
                    >
                      <Icon className="h-6 w-6" style={{ color: theme.iconColor }} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-2xl font-extrabold tracking-tight text-[var(--color-foreground)]">
                        <AnimatedCounter value={stat.value} />
                      </p>
                      <p className="mt-0.5 truncate text-xs font-semibold text-[var(--color-muted)] sm:text-sm">
                        {stat.label}
                      </p>
                    </div>
                  </div>
                  {stat.change && (
                    <span
                      className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        stat.trend === 'down' ? 'bg-rose-50 text-rose-700' : theme.pillBg
                      }`}
                    >
                      {stat.trend === 'up' && <ArrowUpRight className="h-3 w-3" />}
                      {stat.trend === 'down' && <ArrowDownRight className="h-3 w-3" />}
                      {stat.change}
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          )

          return (
            <motion.div key={stat.id} variants={reduceMotion ? undefined : item}>
              {path ? (
                <Link
                  to={path}
                  className="block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C9D2]"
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

      {/* Row 2: School Campus Banner (7 cols) + Quick Actions (5 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div
          style={{ background: 'var(--color-brand-gradient)' }}
          className="relative overflow-hidden rounded-[22px] text-[var(--color-primary-foreground)] shadow-[var(--shadow-lg)] lg:col-span-7"
        >
          {/* Campus visual on right with seamless theme gradient blend */}
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[52%] overflow-hidden sm:block">
            <img
              src={authCampusPhoto}
              alt={`${APP_NAME} Campus`}
              className="vetriea-banner-motion h-full w-full object-cover object-center opacity-85"
            />
            <div
              className="absolute inset-0"
              style={{
                background: 'linear-gradient(90deg, var(--color-secondary) 0%, var(--color-tertiary-overlay) 52%, transparent 100%)',
              }}
            />
          </div>

          <div className="relative z-10 flex h-full flex-col justify-between gap-4 p-6 sm:max-w-[62%] sm:p-7">
            <div>
              <span className="inline-flex items-center rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold text-[#A7F3F7] backdrop-blur-md">
                {APP_NAME}
              </span>
              <h2 className="mt-3 text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">
                Complete {APP_NAME} for Modern Campuses
              </h2>
              <p className="mt-2 text-xs font-medium text-[#D2F0F4] sm:text-sm">
                Admissions • Academics • Attendance • Exams • Reports
              </p>
            </div>
            <div>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="rounded-full border-white/80 bg-white px-5 font-bold text-[#082B4C] shadow-md hover:bg-[#E5F5FC] hover:text-[#061D35]"
              >
                <Link to={isSetupOwner ? '/setup' : '/students'}>
                  Explore Modules <ArrowRight className="ml-1.5 h-4 w-4 text-[var(--color-primary)]" />
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Quick Actions Card */}
        <Card className="border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)] lg:col-span-5">
          <CardHeader className="pb-3 pt-5 px-5">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[var(--color-foreground)]">
              <Zap className="h-4.5 w-4.5 text-[var(--color-primary)]" />
              Quick Actions
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            {visibleActions.length === 0 ? (
              <p className="text-xs text-[var(--color-muted)]">Quick shortcuts for your role will appear here.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
                {visibleActions.slice(0, 6).map((action, idx) => {
                  const style = QUICK_ACTION_STYLES[idx % QUICK_ACTION_STYLES.length]
                  const ActionIcon = style.icon
                  return (
                    <Link
                      key={action.path}
                      to={action.path}
                      className={`group flex items-center gap-2.5 rounded-xl border p-2.5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm ${style.bg}`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-transform group-hover:scale-105 ${style.iconBg}`}
                      >
                        <ActionIcon className="h-4 w-4" />
                      </span>
                      <span className="truncate text-xs font-semibold text-[var(--color-foreground)]">
                        {action.label}
                      </span>
                    </Link>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Role-specific Live Today Schedule for teachers/students/HODs */}
      {(role === 'teacher' || role === 'student' || role === 'hod') && (
        <TodayScheduleCard showTimetableLink />
      )}

      {/* Row 3: Student Distribution (4 cols) + Attendance Overview (4 cols) + Examination Status (4 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Student Distribution */}
        <Card className="border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)] lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-5 px-5">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[var(--color-foreground)]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                <PieChartIcon className="h-4 w-4" />
              </span>
              Student Distribution
            </CardTitle>
            <span className="text-xs font-semibold text-[var(--color-muted)]">
              Total: <strong className="text-[var(--color-foreground)]">{totalDistStudents}</strong>
            </span>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            {studentDist.length === 0 ? (
              <EmptyState
                icon={GraduationCap}
                title="No students enrolled yet"
                description="Enroll students to see distribution across divisions."
                className="py-6"
              />
            ) : (
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <div className="relative h-40 w-40 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={studentDist}
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={66}
                        paddingAngle={3}
                        dataKey="count"
                      >
                        {studentDist.map((entry, idx) => (
                          <Cell
                            key={idx}
                            fill={activeTheme.chartColors[idx % activeTheme.chartColors.length] || entry.color}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--color-card)',
                          border: '1px solid var(--color-border)',
                          borderRadius: '12px',
                          fontSize: '12px',
                          color: 'var(--color-foreground)',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-lg font-extrabold text-[var(--color-foreground)]">{totalDistStudents}</span>
                    <span className="text-[11px] font-medium text-[var(--color-muted)]">Students</span>
                  </div>
                </div>

                <div className="w-full space-y-2 text-xs">
                  {studentDist.map((slice, idx) => {
                    const sliceColor = activeTheme.chartColors[idx % activeTheme.chartColors.length] || slice.color
                    return (
                      <div key={slice.name} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: sliceColor }} />
                          <span className="truncate font-medium text-[var(--color-foreground)]">{slice.name}</span>
                        </span>
                        <span className="shrink-0 tabular-nums font-bold text-[var(--color-foreground)]">
                          {slice.count}{' '}
                          <span className="font-normal text-[var(--color-muted)]">({slice.pct}%)</span>
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Attendance Overview */}
        <Card className="border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)] lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-5 px-5">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[var(--color-foreground)]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                <CalendarDays className="h-4 w-4" />
              </span>
              Attendance Overview
            </CardTitle>
            <Badge variant="outline" className="text-[11px] font-semibold">
              Recent Days
            </Badge>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            {attendanceBars.length === 0 ? (
              <EmptyState
                icon={ClipboardCheck}
                title="No attendance data yet"
                description="Daily attendance percentages will appear as classes submit attendance."
                className="py-6"
              />
            ) : (
              <div className="h-44 pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={attendanceBars}>
                    <defs>
                      <linearGradient id="attBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-accent)" />
                        <stop offset="100%" stopColor="var(--color-primary)" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="day" stroke="var(--color-muted)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis domain={[0, 100]} stroke="var(--color-muted)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                    <Tooltip
                      formatter={(val: unknown) => [`${val}%`, 'Attendance']}
                      contentStyle={{
                        backgroundColor: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="pct" fill="url(#attBarGrad)" radius={[8, 8, 2, 2]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Examination Status */}
        <Card className="border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)] lg:col-span-4">
          <CardHeader className="pb-3 pt-5 px-5">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[var(--color-foreground)]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                <Award className="h-4 w-4" />
              </span>
              Examination Status
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <div className="flex items-center gap-3">
              <div className="flex-1 space-y-2.5">
                <Link
                  to="/exams"
                  className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3.5 py-2.5 transition-colors hover:border-[var(--color-primary)]"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold text-[var(--color-foreground)]">
                    <Clock className="h-4 w-4 text-[var(--color-primary)]" />
                    Upcoming Exams
                  </span>
                  <span className="inline-flex h-6 min-w-7 items-center justify-center rounded-full bg-[var(--color-primary-soft)] px-2 text-xs font-bold text-[var(--color-primary)]">
                    {examStatus.upcoming}
                  </span>
                </Link>

                <Link
                  to="/exams"
                  className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 transition-colors hover:border-amber-500"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold text-[var(--color-foreground)]">
                    <Activity className="h-4 w-4 text-amber-500" />
                    Ongoing Exams
                  </span>
                  <span className="inline-flex h-6 min-w-7 items-center justify-center rounded-full bg-amber-500/15 px-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                    {examStatus.ongoing}
                  </span>
                </Link>

                <Link
                  to="/results"
                  className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-2.5 transition-colors hover:border-emerald-500"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold text-[var(--color-foreground)]">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    Completed Exams
                  </span>
                  <span className="inline-flex h-6 min-w-7 items-center justify-center rounded-full bg-emerald-500/15 px-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    {examStatus.completed}
                  </span>
                </Link>
              </div>

              {/* Clean clipboard SVG illustration */}
              <div className="hidden shrink-0 sm:block" aria-hidden="true">
                <svg viewBox="0 0 84 96" className="h-24 w-20">
                  <rect x="10" y="14" width="60" height="74" rx="10" fill="#7CECF4" stroke="#082B4C" strokeWidth="2" />
                  <rect x="16" y="22" width="48" height="60" rx="6" fill="#FFFFFF" />
                  <rect x="28" y="8" width="24" height="12" rx="4" fill="#008C95" stroke="#082B4C" strokeWidth="1.5" />
                  <path d="M23 36l4 4 7-7M23 50l4 4 7-7M23 64l4 4 7-7" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  <path d="M39 37h18M39 51h18M39 65h14" stroke="#9EC4DF" strokeWidth="3" strokeLinecap="round" />
                  <path d="M68 42l8 8-18 18-9 2 2-9z" fill="#F59E0B" stroke="#082B4C" strokeWidth="1.5" />
                </svg>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 4: Recent Students (8 cols) + Today's Schedule (4 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Recent Students Table */}
        <Card className="border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)] lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between pb-3 pt-5 px-5">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[var(--color-foreground)]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                <Users className="h-4 w-4" />
              </span>
              Recent Students
            </CardTitle>
            <Link
              to="/students"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:text-[var(--color-secondary)]"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            {recentStudents.length === 0 ? (
              <EmptyState
                icon={GraduationCap}
                title="No students recorded yet"
                description="Newly enrolled students will appear here with quick profile access."
                className="py-8"
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
                <table className="w-full min-w-[640px] text-xs sm:text-sm">
                  <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                    <tr>
                      <th className="px-3 py-2.5 text-left">#</th>
                      <th className="px-3 py-2.5 text-left">Admission No.</th>
                      <th className="px-3 py-2.5 text-left">Student Name</th>
                      <th className="px-3 py-2.5 text-left">Class</th>
                      <th className="px-3 py-2.5 text-left">Division</th>
                      <th className="px-3 py-2.5 text-left">Gender</th>
                      <th className="px-3 py-2.5 text-left">Admission Date</th>
                      <th className="px-3 py-2.5 text-left">Status</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {recentStudents.map((st, idx) => (
                      <tr key={st.id} className="hover:bg-[var(--color-primary-soft)] transition-colors">
                        <td className="px-3 py-2.5 font-medium text-[var(--color-muted)]">{idx + 1}</td>
                        <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[var(--color-primary)]">
                          {st.admissionNumber || '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <UserAvatar
                              avatarUrl={st.avatarUrl}
                              firstName={st.name.split(' ')[0]}
                              lastName={st.name.split(' ').slice(1).join(' ')}
                              size="sm"
                              className="h-7 w-7"
                            />
                            <span className="font-semibold text-[var(--color-foreground)]">{st.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[var(--color-foreground)]">{st.class || '—'}</td>
                        <td className="px-3 py-2.5 text-[var(--color-muted)]">{st.division || '—'}</td>
                        <td className="px-3 py-2.5 text-[var(--color-muted)]">{st.gender}</td>
                        <td className="px-3 py-2.5 text-[var(--color-muted)] tabular-nums">{st.admissionDate}</td>
                        <td className="px-3 py-2.5">
                          <Badge variant={st.status === 'active' ? 'success' : 'secondary'} className="capitalize">
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            {st.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="View student"
                              aria-label={`View ${st.name}`}
                              onClick={() => navigate(`/students/${st.id}`)}
                              className="h-7 w-7 text-[#0284C7] hover:bg-[#E5F4FC]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="Manage student"
                              aria-label={`Manage ${st.name}`}
                              onClick={() => navigate('/students')}
                              className="h-7 w-7 text-[#6366F1] hover:bg-[#EEF0FD]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Today's Schedule */}
        <Card className="border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)] lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between pb-3 pt-5 px-5">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[var(--color-foreground)]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                <Calendar className="h-4 w-4" />
              </span>
              Today&apos;s Schedule
            </CardTitle>
            <Link
              to="/timetable"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:text-[var(--color-secondary)]"
            >
              View Timetable <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5 px-5 pb-5">
            {todaySchedule.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="No classes scheduled today"
                description="Published timetable slots for today will show here."
                className="py-6"
              />
            ) : (
              todaySchedule.map((slot) =>
                slot.kind === 'break' ? (
                  <div
                    key={slot.id}
                    className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs"
                  >
                    <span className="min-w-[86px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                      {slot.time}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
                      <Coffee className="h-3.5 w-3.5" />
                      {slot.subject}
                    </span>
                  </div>
                ) : (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3.5 py-2.5 text-xs transition-colors hover:border-[var(--color-primary-border)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="min-w-[86px] shrink-0 font-semibold text-[var(--color-muted)] tabular-nums">
                        {slot.time}
                      </span>
                      <span className="truncate font-bold text-[var(--color-foreground)]">{slot.subject}</span>
                    </div>
                    {slot.classSection && (
                      <Badge variant="outline" className="shrink-0 bg-[var(--color-card)] text-[11px] font-semibold text-[var(--color-foreground)]">
                        {slot.classSection}
                      </Badge>
                    )}
                  </div>
                ),
              )
            )}
          </CardContent>
        </Card>
      </div>

      {/* Additional Live Revenue, Events & Audit Activity when available */}
      {(showAnalytics && data.revenueData.length > 0) ||
      data.upcomingEvents.length > 0 ||
      data.recentActivities.length > 0 ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {showAnalytics && data.revenueData.length > 0 && (
            <Card className="border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)] lg:col-span-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="h-4 w-4 text-[var(--color-primary)]" />
                  Revenue &amp; Admissions Trend
                </CardTitle>
                <CardDescription>Monthly financial &amp; enrollment progression</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.revenueData}>
                      <defs>
                        <linearGradient id="revTrend" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                      <XAxis dataKey="month" stroke="var(--color-muted)" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke="var(--color-muted)" fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Area type="monotone" dataKey="revenue" stroke="var(--color-primary)" fill="url(#revTrend)" strokeWidth={2.5} name="Revenue" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}

          {data.upcomingEvents.length > 0 && (
            <Card className="border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)] lg:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarDays className="h-4 w-4 text-[var(--color-primary)]" />
                  Upcoming Events
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.upcomingEvents.map((ev) => (
                  <div key={ev.id} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-2.5 text-xs">
                    <p className="font-semibold text-[var(--color-foreground)] truncate">{ev.title}</p>
                    <p className="mt-0.5 text-[var(--color-muted)]">{ev.date} · {ev.type}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {data.recentActivities.length > 0 && (
            <Card className="border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)] lg:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-4 w-4 text-[var(--color-primary)]" />
                  Recent Activity
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.recentActivities.map((act) => (
                  <div key={act.id} className="border-b border-[var(--color-border)] pb-2 last:border-0 last:pb-0 text-xs">
                    <p className="font-semibold text-[var(--color-foreground)] truncate">{act.action}</p>
                    <p className="text-[#52677D] truncate">{act.detail}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      ) : null}
    </div>
  )
}
