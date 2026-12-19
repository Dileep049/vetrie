import { useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Camera, Trash2 } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ROLE_LABELS, ROLE_COLORS } from '@/constants/roles'
import type { UserRole } from '@/types/auth'
import { useStaff } from '@/features/school/hooks/useSchool'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaffDuties, useSubjects, useWorkload } from '@/features/setup/hooks/useSetupData'
import { TodayScheduleCard } from '@/features/academics/components/TodayScheduleCard'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { readImageFileAsDataUrl } from '@/utils/fileToDataUrl'
import { Card, CardContent, CardHeader, CardTitle, UserAvatar, Badge, Button } from '@/components/ui'

export default function ProfilePage() {
  const { user, uploadAvatar, removeAvatar } = useAuth()
  const qc = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const scope = useTenantScope()
  const isSchoolStaff = Boolean(user && !['student', 'parent', 'super_admin'].includes(user.role))
  const { data: staffData } = useStaff({ ...scope, limit: 100 })
  const { data: workload = [] } = useWorkload()
  const { data: subjects = [] } = useSubjects()
  const { data: duties = [] } = useStaffDuties()

  const myStaffRecord = useMemo(() => {
    if (!user || !staffData?.data) return undefined
    const email = user.email.toLowerCase()
    const full = `${user.firstName} ${user.lastName}`.trim().toLowerCase()
    return staffData.data.find(
      (s) => s.email.toLowerCase() === email || `${s.firstName} ${s.lastName}`.trim().toLowerCase() === full,
    )
  }, [user, staffData])

  const myLessons = useMemo(() => {
    if (!myStaffRecord) return []
    const subMap = new Map(subjects.map((s) => [s.id, s]))
    return workload
      .flatMap((w) => {
        const sub = subMap.get(w.subjectId)
        if (!sub) return []
        const allocs = (w.allocations ?? []).filter((a) => a.teacherId === myStaffRecord.id)
        if (allocs.length > 0) {
          return allocs.map((a) => ({
            key: `${w.id}-${a.id}`,
            subjectName: sub.name,
            subjectCode: sub.code,
            lessons: a.lessons,
            note: a.splitClasses || 'Regular allocation',
          }))
        }
        if (w.teacherId === myStaffRecord.id) {
          return [{
            key: w.id,
            subjectName: sub.name,
            subjectCode: sub.code,
            lessons: w.totalLessons || w.hoursPerWeek,
            note: 'Primary teacher',
          }]
        }
        return []
      })
  }, [myStaffRecord, workload, subjects])

  const myDuties = useMemo(
    () => (myStaffRecord ? duties.filter((d) => d.staffId === myStaffRecord.id) : []),
    [myStaffRecord, duties],
  )

  if (!user) return null

  const role = user.role as UserRole
  const currentAvatarUrl = user.avatarUrl || user.avatar || null

  const invalidateStudentViews = () => {
    qc.invalidateQueries({ queryKey: ['school'] })
    qc.invalidateQueries({ queryKey: ['students'] })
    qc.invalidateQueries({ queryKey: ['student'] })
    qc.invalidateQueries({ queryKey: ['academics'] })
    qc.invalidateQueries({ queryKey: ['attendance'] })
    qc.invalidateQueries({ queryKey: ['auth'] })
  }

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setAvatarBusy(true)
    try {
      const payload = await readImageFileAsDataUrl(file)
      await uploadAvatar(payload)
      invalidateStudentViews()
      toast.success('Profile photo updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload photo')
    } finally {
      setAvatarBusy(false)
    }
  }

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true)
    try {
      await removeAvatar()
      invalidateStudentViews()
      toast.success('Profile photo removed')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove photo')
    } finally {
      setAvatarBusy(false)
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader title="Profile" description="Manage your account information and active assignments." />

      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <UserAvatar
                avatarUrl={currentAvatarUrl}
                firstName={user.firstName}
                lastName={user.lastName}
                size="xl"
                className="h-16 w-16 text-lg"
              />
              <div>
                <h2 className="text-xl font-semibold">
                  {user.firstName} {user.lastName}
                </h2>
                <p className="text-[var(--color-muted)]">{user.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge
                    style={{
                      backgroundColor: `${ROLE_COLORS[role]}20`,
                      color: ROLE_COLORS[role],
                    }}
                  >
                    {ROLE_LABELS[role]}
                  </Badge>
                  {myStaffRecord?.staffCategory === 'academic' && (
                    <Badge variant="outline">Teaching Staff</Badge>
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handleAvatarSelected}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={avatarBusy}
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="h-4 w-4 mr-1.5" />
                {currentAvatarUrl ? 'Change Photo' : 'Upload Photo'}
              </Button>
              {currentAvatarUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={avatarBusy}
                  onClick={handleRemoveAvatar}
                >
                  <Trash2 className="h-4 w-4 mr-1.5" />
                  Remove
                </Button>
              )}
            </div>
          </div>
          {myStaffRecord?.academicRoles && myStaffRecord.academicRoles.length > 0 && (
            <p className="mt-3 text-xs text-[var(--color-muted)]">
              Academic Roles: {myStaffRecord.academicRoles.join(' · ')}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Account Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[
            { label: 'Email', value: user.email },
            { label: 'Role', value: ROLE_LABELS[role] },
            { label: 'School', value: user.schoolName ?? 'Platform Admin' },
            { label: 'Tenant ID', value: user.tenantId ?? 'N/A' },
            { label: 'Status', value: user.isActive ? 'Active' : 'Inactive' },
            { label: 'Last Login', value: user.lastLogin ? new Date(user.lastLogin).toLocaleString() : 'N/A' },
          ].map((field) => (
            <div key={field.label} className="flex justify-between py-2 border-b border-[var(--color-border)] last:border-0">
              <span className="text-sm text-[var(--color-muted)]">{field.label}</span>
              <span className="text-sm font-medium">{field.value}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      {isSchoolStaff && (myLessons.length > 0 || myDuties.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>Weekly Workload &amp; Additional Staff Duties</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {myLessons.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                  Assigned Teaching Lessons ({myLessons.reduce((n, l) => n + l.lessons, 0)} / week)
                </p>
                {myLessons.map((l) => (
                  <div key={l.key} className="flex items-center justify-between rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm">
                    <div>
                      <span className="font-medium">{l.subjectName}</span>
                      <span className="ml-2 text-xs text-[var(--color-muted)]">{l.subjectCode} · {l.note}</span>
                    </div>
                    <span className="font-semibold tabular-nums">{l.lessons} lessons/wk</span>
                  </div>
                ))}
              </div>
            )}
            {myDuties.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                  Additional Staff Duties ({myDuties.reduce((n, d) => n + d.slotsPerWeek, 0)} slot(s) / week)
                </p>
                {myDuties.map((d) => (
                  <div key={d.id} className="flex items-center justify-between rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm">
                    <div>
                      <span className="font-medium">{d.dutyType}</span>
                      <span className="ml-2 text-xs text-[var(--color-muted)]">
                        {d.dayPattern || 'Weekly'} · {d.minutesPerSlot} min
                      </span>
                    </div>
                    <span className="font-semibold tabular-nums">{d.slotsPerWeek} slot(s)/wk</span>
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
    </div>
  )
}
