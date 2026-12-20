import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Building2,
  School,
  CreditCard,
  Receipt,
  TrendingUp,
  Users,
  ArrowRight,
  Boxes,
} from 'lucide-react'
import { useSuperAdminStats } from '@/features/super-admin/hooks/useSuperAdmin'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { formatCurrency, formatNumber } from '@/features/super-admin/utils/formatters'
import { Card, CardContent, CardHeader, CardTitle, Button, Skeleton, Badge, AnimatedCounter } from '@/components/ui'

const quickLinks = [
  { label: 'Tenants', path: '/super-admin/tenants', icon: Building2, description: 'Manage organizations' },
  { label: 'Schools', path: '/super-admin/schools', icon: School, description: 'All school accounts' },
  { label: 'Plans', path: '/super-admin/plans', icon: CreditCard, description: 'Pricing tiers' },
  { label: 'Subscriptions', path: '/super-admin/subscriptions', icon: Receipt, description: 'Billing & renewals' },
  { label: 'System Registry', path: '/super-admin/system-registry', icon: Boxes, description: 'Modals, schemas & API map' },
]

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
}

const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0 },
}

export default function SuperAdminOverviewPage() {
  const { data: stats, isLoading } = useSuperAdminStats()

  const statCards = [
    { label: 'Total Tenants', value: stats?.totalTenants, sub: `${stats?.activeTenants ?? 0} active`, icon: Building2, color: 'var(--color-chart-1)' },
    { label: 'Total Schools', value: stats?.totalSchools, sub: `${stats?.activeSchools ?? 0} active`, icon: School, color: 'var(--color-chart-2)' },
    { label: 'Active Subscriptions', value: stats?.activeSubscriptions, sub: `${stats?.trialSubscriptions ?? 0} on trial`, icon: Receipt, color: 'var(--color-chart-3)' },
    { label: 'Monthly Revenue', value: stats ? formatCurrency(stats.monthlyRevenue) : undefined, sub: 'From active subs', icon: TrendingUp, color: 'var(--color-chart-4)', isFormatted: true },
  ]

  return (
    <div className="space-y-8">
      <PageHeader
        title="Super Admin"
        description="Platform-wide overview of tenants, schools, and subscriptions."
      />

      <motion.div variants={container} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon
          const rawVal = stat.isFormatted ? (stat.value ?? '0') : formatNumber((stat.value as number) ?? 0)
          return (
            <motion.div key={stat.label} variants={item}>
              <Card className="hover:-translate-y-0.5 hover:border-[#79D8DF] hover:shadow-[0_14px_30px_-12px_rgba(7,84,123,0.2)] transition-all duration-200">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div
                      className="flex h-11 w-11 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `color-mix(in srgb, ${stat.color} 15%, transparent)` }}
                    >
                      <Icon className="h-5 w-5" style={{ color: stat.color }} />
                    </div>
                  </div>
                  {isLoading ? (
                    <Skeleton className="h-8 w-20 mb-2" />
                  ) : (
                    <p className="text-2xl font-bold text-[#071C3D]">
                      <AnimatedCounter value={rawVal} />
                    </p>
                  )}
                  <p className="text-sm font-medium text-[#4B6580]">{stat.label}</p>
                  {!isLoading && stat.sub && (
                    <p className="text-xs text-[#647D98] mt-1">{stat.sub}</p>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )
        })}
      </motion.div>

      <div>
        <h2 className="text-lg font-semibold mb-4">Quick Access</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quickLinks.map((link) => {
            const Icon = link.icon
            return (
              <Link key={link.path} to={link.path}>
                <Card className="group hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] hover:border-[var(--color-primary)] transition-all cursor-pointer h-full">
                  <CardContent className="p-5 flex items-center gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)] transition-colors group-hover:bg-[image:var(--color-brand-gradient)] group-hover:text-white">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-[var(--color-foreground)]">{link.label}</p>
                      <p className="text-xs text-[var(--color-muted)]">{link.description}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[var(--color-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-primary)] shrink-0" />
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Platform Health
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--color-border)] p-4">
              <p className="text-sm text-[var(--color-muted)]">Subscription Rate</p>
              <p className="text-2xl font-bold mt-1">
                {stats && stats.totalSchools > 0
                  ? `${Math.round((stats.activeSubscriptions / stats.totalSchools) * 100)}%`
                  : '—'}
              </p>
              <Badge variant="success" className="mt-2">Healthy</Badge>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] p-4">
              <p className="text-sm text-[var(--color-muted)]">Trial Conversions</p>
              <p className="text-2xl font-bold mt-1">{stats?.trialSubscriptions ?? 0}</p>
              <Badge variant="warning" className="mt-2">Pending</Badge>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] p-4">
              <p className="text-sm text-[var(--color-muted)]">Total Subscriptions</p>
              <p className="text-2xl font-bold mt-1">{stats?.totalSubscriptions ?? 0}</p>
              <Button variant="link" className="mt-1 p-0 h-auto" asChild>
                <Link to="/super-admin/subscriptions">View all →</Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
