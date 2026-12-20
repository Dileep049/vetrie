import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CheckCheck,
  CheckCircle2,
  Clock,
  Fingerprint,
  GraduationCap,
  Info,
  KeyRound,
  Layers,
  Mail,
  MapPin,
  Phone,
  PhoneCall,
  ShieldCheck,
  User as UserIcon,
  Users,
} from 'lucide-react'
import { ChangePasswordModal } from '@/features/auth/components/ChangePasswordModal'
import { TodayScheduleCard } from '@/features/academics/components/TodayScheduleCard'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import { apiGet, apiPost } from '@/lib/http'
import { authService } from '@/services/authService'
import type { ProfileActivityItem, RichProfileResponse } from '@/types/auth'
import { cn } from '@/utils/cn'

type ProfileTabId = 'personal' | 'security' | 'notifications' | 'activity'

interface LessonAllocationSummary {
  key: string
  subjectName: string
  subjectCode: string
  lessons: number
  note: string
}

interface StaffDutySummary {
  id: string
  dutyType: string
  dayPattern?: string
  minutesPerSlot: number
  slotsPerWeek: number
}

interface AppNotificationItem {
  id: string
  type: string
  title: string
  message: string
  readAt?: string
  createdAt: string
}

interface ProfileTabsViewProps {
  profile: RichProfileResponse
  myLessons: LessonAllocationSummary[]
  myDuties: StaffDutySummary[]
  onEditProfile: () => void
}

function formatDisplayDate(value?: string): string {
  if (!value) return 'Not specified'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatDisplayDateTime(value?: string): string {
  if (!value) return 'Not available'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatGender(value?: string): string {
  if (!value) return 'Not specified'
  return value
    .split('_')
    .map((p) => (p ? `${p[0].toUpperCase()}${p.slice(1)}` : ''))
    .join(' ')
}

function InfoRow({
  icon: Icon,
  label,
  value,
  highlight,
}: {
  icon: typeof UserIcon
  label: string
  value: string
  highlight?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border)] py-3.5 last:border-b-0">
      <span className="flex items-center gap-2.5 text-sm font-medium text-[var(--color-muted)]">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
          <Icon className="h-4 w-4" />
        </span>
        {label}
      </span>
      <span
        className={cn(
          'text-right text-sm font-semibold break-words max-w-[60%]',
          highlight ? 'text-[var(--color-primary)]' : 'text-[var(--color-foreground)]',
        )}
      >
        {value}
      </span>
    </div>
  )
}

export function ProfileTabsView({
  profile,
  myLessons,
  myDuties,
  onEditProfile,
}: ProfileTabsViewProps) {
  const [activeTab, setActiveTab] = useState<ProfileTabId>('personal')
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)
  const qc = useQueryClient()

  const { user, personal, contact, account } = profile

  const { data: notifData, isLoading: notifLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiGet<{ items: AppNotificationItem[]; unreadCount: number }>('/notifications'),
  })

  const { data: activityData, isLoading: activityLoading } = useQuery({
    queryKey: ['auth', 'profile-activity', user.id],
    queryFn: () => authService.getMyActivity(),
    enabled: activeTab === 'activity',
  })

  const markRead = useMutation({
    mutationFn: (id: string) => apiPost(`/notifications/${id}/read`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['notifications-badge'] })
    },
  })

  const markAllRead = useMutation({
    mutationFn: () => apiPost('/notifications/read-all', {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['notifications-badge'] })
    },
  })

  const notifications = notifData?.items ?? []
  const unreadCount = notifData?.unreadCount ?? 0
  const activityItems: ProfileActivityItem[] = activityData?.items ?? []

  const fullAddress = [contact.address, contact.city, contact.state, contact.pincode]
    .filter(Boolean)
    .join(', ')

  const tabs: Array<{ id: ProfileTabId; label: string; icon: typeof UserIcon; badge?: number }> = [
    { id: 'personal', label: 'Personal Information', icon: UserIcon },
    { id: 'security', label: 'Account & Security', icon: ShieldCheck },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount > 0 ? unreadCount : undefined },
    { id: 'activity', label: 'Activity Log', icon: Activity },
  ]

  return (
    <div className="space-y-6">
      {/* Modern Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Profile sections"
        className="flex items-center gap-2 overflow-x-auto rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-2 shadow-[var(--shadow-sm)]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon
          const selected = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              style={selected ? { background: 'var(--color-brand-gradient-active)' } : undefined}
              className={cn(
                'inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-200',
                selected
                  ? 'text-[var(--color-primary-foreground)] shadow-[var(--shadow-md)]'
                  : 'text-[var(--color-muted)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-foreground)]',
              )}
            >
              <Icon className={cn('h-4 w-4', selected ? 'text-[var(--color-accent-bright)]' : 'text-[var(--color-primary)]')} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-bold',
                    selected ? 'bg-white/20 text-white' : 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]',
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* TAB 1: Personal & Contact Information */}
      {activeTab === 'personal' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 animate-in fade-in duration-200">
          <Card className="rounded-3xl border-[var(--color-border)] bg-[var(--color-card)] shadow-[0_14px_34px_-18px_rgba(8,43,76,0.2)]">
            <CardHeader className="border-b border-[var(--color-border)] pb-4">
              <CardTitle className="flex items-center gap-2.5 text-base font-bold text-[var(--color-foreground)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[image:var(--color-brand-gradient)] text-white">
                  <UserIcon className="h-4 w-4" />
                </span>
                Personal Information
              </CardTitle>
            </CardHeader>
            <CardContent className="px-6 py-3">
              <InfoRow icon={UserIcon} label="Full Name" value={personal.fullName} />
              <InfoRow icon={ShieldCheck} label="Role" value={personal.roleLabel} highlight />
              <InfoRow icon={Building2} label="School" value={personal.schoolName} />
              <InfoRow
                icon={Briefcase}
                label={user.role === 'student' ? 'Class / Division' : 'Department'}
                value={
                  user.role === 'student' && account.className
                    ? `Class ${account.className}${account.section ? ` - ${account.section}` : ''}`
                    : personal.department || 'General'
                }
              />
              <InfoRow icon={BadgeCheck} label="Gender" value={formatGender(personal.gender)} />
              <InfoRow icon={Calendar} label="Date of Birth" value={formatDisplayDate(personal.dateOfBirth)} />
              {personal.showTenantId && (
                <InfoRow icon={Fingerprint} label="Tenant ID" value={personal.tenantId || 'Global'} />
              )}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-[var(--color-border)] bg-[var(--color-card)] shadow-[0_14px_34px_-18px_rgba(8,43,76,0.2)]">
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-[var(--color-border)] pb-4">
              <CardTitle className="flex items-center gap-2.5 text-base font-bold text-[var(--color-foreground)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[image:var(--color-brand-gradient-r)] text-white">
                  <Phone className="h-4 w-4" />
                </span>
                Contact Information
              </CardTitle>
              <Button type="button" size="sm" variant="outline" onClick={onEditProfile}>
                Update Contact
              </Button>
            </CardHeader>
            <CardContent className="px-6 py-3">
              <InfoRow icon={Mail} label="Email Address" value={contact.email} />
              <InfoRow icon={Phone} label="Mobile Number" value={contact.phone || 'Not provided'} />
              <InfoRow
                icon={PhoneCall}
                label="Alternate Number"
                value={contact.alternatePhone || 'Not provided'}
              />
              <InfoRow icon={MapPin} label="Address" value={fullAddress || 'Not provided'} />
              {personal.roleDescription && (
                <div className="mt-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5 text-xs text-[var(--color-muted-foreground)]">
                  <span className="font-semibold text-[var(--color-foreground)]">Access Scope: </span>
                  {personal.roleDescription}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: Account & Security + Role Assignments */}
      {activeTab === 'security' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="rounded-3xl border-[var(--color-border)] bg-[var(--color-card)] shadow-[0_14px_34px_-18px_rgba(8,43,76,0.2)]">
              <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
                <CardTitle className="flex items-center gap-2.5 text-base font-bold text-[var(--color-foreground)]">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[image:var(--color-brand-gradient)] text-white">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  Account Status &amp; Security
                </CardTitle>
                <Badge
                  className={
                    account.isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }
                >
                  {account.status ? account.status.replace('_', ' ').toUpperCase() : 'ACTIVE'}
                </Badge>
              </CardHeader>
              <CardContent className="px-6 py-4 space-y-4">
                <InfoRow icon={Fingerprint} label="Account ID" value={account.id} />
                <InfoRow
                  icon={Calendar}
                  label={user.role === 'student' ? 'Enrollment Date' : 'Joining / Member Since'}
                  value={formatDisplayDate(account.joiningDate || account.createdAt)}
                />
                <InfoRow icon={Clock} label="Last Login" value={formatDisplayDateTime(account.lastLogin)} />

                <div className="flex flex-col gap-3 rounded-2xl border border-[var(--color-primary-border)] bg-gradient-to-r from-[var(--color-surface-subtle)] to-[var(--color-primary-soft)] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-bold text-[var(--color-foreground)]">Password &amp; Authentication</p>
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      Keep your account protected with a strong unique password.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setChangePasswordOpen(true)}
                    className="gap-1.5 shrink-0"
                  >
                    <KeyRound className="h-4 w-4" />
                    Change Password
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Role-Specific Context & Active Assignments Card */}
            <Card className="rounded-3xl border-[var(--color-border)] bg-[var(--color-card)] shadow-[0_14px_34px_-18px_rgba(8,43,76,0.2)]">
              <CardHeader className="border-b border-[var(--color-border)] pb-4">
                <CardTitle className="flex items-center gap-2.5 text-base font-bold text-[var(--color-foreground)]">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[image:var(--color-brand-gradient-r)] text-white">
                    <Layers className="h-4 w-4" />
                  </span>
                  Role &amp; Active Assignments
                </CardTitle>
              </CardHeader>
              <CardContent className="px-6 py-4 space-y-4">
                {user.role === 'student' ? (
                  <>
                    <InfoRow
                      icon={GraduationCap}
                      label="Student Code"
                      value={account.studentCode || account.admissionNumber || 'N/A'}
                    />
                    <InfoRow
                      icon={Layers}
                      label="Class &amp; Roll Number"
                      value={
                        account.className
                          ? `Class ${account.className}-${account.section || ''} · Roll ${account.rollNumber || '-'}`
                          : 'Not assigned'
                      }
                    />
                    <InfoRow icon={Calendar} label="Academic Year" value={account.academicYear || 'Current'} />
                    <div className="pt-1">
                      <Link
                        to="/my-profile"
                        className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-primary-soft)] px-4 py-2.5 text-sm font-semibold text-[var(--color-primary)] transition-colors hover:bg-[var(--color-primary-border)]"
                      >
                        Open Complete Academic &amp; Student Dossier
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </>
                ) : user.role === 'parent' ? (
                  <>
                    <InfoRow icon={Users} label="Relation" value={formatGender(account.relation || 'Parent')} />
                    <InfoRow icon={Briefcase} label="Occupation" value={account.occupation || 'Not specified'} />
                    <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5">
                      <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-foreground)]">Linked Children</p>
                      {account.childrenNames && account.childrenNames.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {account.childrenNames.map((child) => (
                            <Badge key={child} variant="outline" className="bg-[var(--color-card)] text-[var(--color-foreground)]">
                              {child}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">No linked children records found.</p>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {account.employeeId && (
                      <InfoRow icon={BadgeCheck} label="Employee ID" value={account.employeeId} />
                    )}
                    <InfoRow icon={Briefcase} label="Designation" value={personal.designation || personal.roleLabel} />
                    {account.reportingManagerName && (
                      <InfoRow icon={UserIcon} label="Reporting Manager" value={account.reportingManagerName} />
                    )}
                    <InfoRow
                      icon={ShieldCheck}
                      label="Assigned Permissions"
                      value={`${user.role === 'super_admin' ? 'All Platform Modules' : `${user.permissions.length} granular permissions`}`}
                    />
                    {account.academicRoles && account.academicRoles.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {account.academicRoles.map((ar) => (
                          <Badge key={ar} variant="outline" className="bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary-border)]">
                            {ar}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Workload & Duties (for School Staff) */}
          {(myLessons.length > 0 || myDuties.length > 0) && (
            <Card className="rounded-3xl border-[var(--color-border)] bg-[var(--color-card)] shadow-[0_14px_34px_-18px_rgba(8,43,76,0.2)]">
              <CardHeader className="border-b border-[var(--color-border)] pb-4">
                <CardTitle className="text-base font-bold text-[var(--color-foreground)]">
                  Weekly Workload &amp; Additional Staff Duties
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-2">
                {myLessons.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                      Assigned Teaching Lessons ({myLessons.reduce((n, l) => n + l.lessons, 0)} / week)
                    </p>
                    {myLessons.map((l) => (
                      <div
                        key={l.key}
                        className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3.5 py-2.5 text-sm"
                      >
                        <div>
                          <span className="font-semibold text-[var(--color-foreground)]">{l.subjectName}</span>
                          <span className="ml-2 text-xs text-[var(--color-muted-foreground)]">
                            {l.subjectCode} · {l.note}
                          </span>
                        </div>
                        <span className="font-bold text-[var(--color-primary)] tabular-nums">{l.lessons} lessons/wk</span>
                      </div>
                    ))}
                  </div>
                )}
                {myDuties.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                      Additional Staff Duties ({myDuties.reduce((n, d) => n + d.slotsPerWeek, 0)} slots / week)
                    </p>
                    {myDuties.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3.5 py-2.5 text-sm"
                      >
                        <div>
                          <span className="font-semibold text-[var(--color-foreground)]">{d.dutyType}</span>
                          <span className="ml-2 text-xs text-[var(--color-muted-foreground)]">
                            {d.dayPattern || 'Weekly'} · {d.minutesPerSlot} min
                          </span>
                        </div>
                        <span className="font-bold text-[var(--color-secondary)] tabular-nums">{d.slotsPerWeek} slots/wk</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {(user.role === 'teacher' || user.role === 'student' || user.role === 'hod') && (
            <TodayScheduleCard showTimetableLink />
          )}

          <ChangePasswordModal open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />
        </div>
      )}

      {/* TAB 3: Notifications */}
      {activeTab === 'notifications' && (
        <Card className="rounded-3xl border-[var(--color-border)] bg-[var(--color-card)] shadow-[0_14px_34px_-18px_rgba(8,43,76,0.2)] animate-in fade-in duration-200">
          <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
            <div>
              <CardTitle className="flex items-center gap-2.5 text-base font-bold text-[var(--color-foreground)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[image:var(--color-brand-gradient)] text-white">
                  <Bell className="h-4 w-4" />
                </span>
                Notifications
              </CardTitle>
              <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                {unreadCount > 0 ? `${unreadCount} unread notification(s)` : 'You are all caught up.'}
              </p>
            </div>
            {unreadCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={markAllRead.isPending}
                onClick={() => markAllRead.mutate()}
                className="gap-1.5"
              >
                <CheckCheck className="h-4 w-4 text-[var(--color-primary)]" />
                Mark all read
              </Button>
            )}
          </CardHeader>
          <CardContent className="p-6">
            {notifLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-2xl bg-[var(--color-surface-subtle)]" />
                ))}
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                  <Bell className="h-6 w-6" />
                </span>
                <p className="mt-3 text-sm font-semibold text-[var(--color-foreground)]">No notifications yet</p>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  Important updates about attendance, approvals, and announcements will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {notifications.map((n) => {
                  const Icon = n.type.includes('reject') || n.type.includes('absent')
                    ? AlertTriangle
                    : n.type.includes('approv') || n.type.includes('hired')
                      ? CheckCircle2
                      : Info
                  const isUnread = !n.readAt
                  return (
                    <div
                      key={n.id}
                      className={cn(
                        'flex flex-col gap-3 rounded-2xl border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between',
                        isUnread
                          ? 'border-[var(--color-primary-border)] bg-[var(--color-primary-soft)]'
                          : 'border-[var(--color-border)] bg-[var(--color-card)]',
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-card)] text-[var(--color-primary)] shadow-xs ring-1 ring-[var(--color-border)]">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-[var(--color-foreground)]">{n.title}</p>
                            {isUnread && (
                              <Badge className="bg-[var(--color-primary)] text-white text-[10px]">Unread</Badge>
                            )}
                          </div>
                          <p className="text-xs text-[var(--color-muted-foreground)]">{n.message}</p>
                          <p className="text-[11px] text-[var(--color-muted-foreground)]">{formatDisplayDateTime(n.createdAt)}</p>
                        </div>
                      </div>
                      {isUnread && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={markRead.isPending}
                          onClick={() => markRead.mutate(n.id)}
                          className="shrink-0 self-start sm:self-center"
                        >
                          Mark read
                        </Button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 4: Activity Log */}
      {activeTab === 'activity' && (
        <Card className="rounded-3xl border-[var(--color-border)] bg-[var(--color-card)] shadow-[0_14px_34px_-18px_rgba(8,43,76,0.2)] animate-in fade-in duration-200">
          <CardHeader className="border-b border-[var(--color-border)] pb-4">
            <CardTitle className="flex items-center gap-2.5 text-base font-bold text-[var(--color-foreground)]">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[image:var(--color-brand-gradient)] text-white">
                <Activity className="h-4 w-4" />
              </span>
              Recent Activity Log
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            {activityLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-2xl bg-[var(--color-surface-subtle)]" />
                ))}
              </div>
            ) : activityItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                  <Activity className="h-6 w-6" />
                </span>
                <p className="mt-3 text-sm font-semibold text-[var(--color-foreground)]">No recorded activity yet</p>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  Your recent account actions and profile updates will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activityItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-card)] text-[var(--color-primary)] ring-1 ring-[var(--color-border)]">
                        <Activity className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--color-foreground)]">{item.details}</span>
                          <Badge variant="outline" className="bg-[var(--color-card)] text-[11px] uppercase text-[var(--color-primary)] border-[var(--color-primary-border)]">
                            {item.module.replace('_', ' ')}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
                          Action: {item.action}
                          {item.ipAddress ? ` · IP: ${item.ipAddress}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-[var(--color-muted-foreground)] shrink-0">
                      {formatDisplayDateTime(item.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
