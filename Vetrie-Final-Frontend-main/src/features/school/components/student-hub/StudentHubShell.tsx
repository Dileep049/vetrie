import { useCallback, useEffect, useMemo } from 'react'
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useStudentProfile } from '../../hooks/useSchool'
import type { StudentAccessActions, StudentProfileSectionKey } from '../../types/student'
import { StudentStatusBadge } from '../StatusBadges'
import { StudentHubProvider } from './StudentHubContext'
import { STUDENT_HUB_TABS } from './studentHubTabs'
import { Button, EditProfileButton, UserAvatar } from '@/components/ui'
import { cn } from '@/utils/cn'

interface Props {
  studentId: string
  basePath: string
  backPath?: string
  backLabel?: string
  canUpdate?: boolean
  canManageSensitive?: boolean
  readOnly?: boolean
  onEdit?: () => void
}

export function StudentHubShell({
  studentId,
  basePath,
  backPath = '/students',
  backLabel = 'Back to students',
  canUpdate = false,
  canManageSensitive = false,
  readOnly = false,
  onEdit,
}: Props) {
  const navigate = useNavigate()
  const { tab } = useParams<{ tab?: string }>()
  const activeTab = STUDENT_HUB_TABS.some((item) => item.id === tab) ? tab : 'profile'

  const { data, isLoading, isError, refetch } = useStudentProfile(studentId)
  const student = data?.student
  const sectionPermissions = data?.sectionPermissions

  const canSection = useCallback(
    (section: StudentProfileSectionKey, action: keyof StudentAccessActions = 'view') => {
      if (!sectionPermissions) {
        if (action === 'edit' || action === 'create' || action === 'delete') {
          return Boolean(canUpdate && !readOnly)
        }
        return true
      }
      return Boolean(sectionPermissions[section]?.actions?.[action])
    },
    [sectionPermissions, canUpdate, readOnly],
  )

  const visibleTabs = useMemo(() => {
    if (!sectionPermissions) return STUDENT_HUB_TABS
    return STUDENT_HUB_TABS.filter((t) => canSection(t.section, 'view'))
  }, [sectionPermissions, canSection])

  const hubValue = useMemo(() => {
    const canViewEmergencyHealth = Boolean(
      data?.canViewEmergencyHealth || data?.healthFieldPermissions?.emergencyMedical,
    )
    const canViewFullHealth = Boolean(data?.canViewFullHealth)
    const canManageHealth = Boolean(data?.canManageHealth) && canUpdate && !readOnly
    return {
      studentId,
      basePath,
      data,
      isLoading,
      isError,
      refetch,
      canUpdate: canUpdate && !readOnly,
      canManageSensitive,
      canViewEmergencyHealth,
      canViewFullHealth,
      canManageHealth,
      sectionPermissions,
      canSection,
      readOnly,
    }
  }, [
    studentId, basePath, data, isLoading, isError, refetch,
    canUpdate, canManageSensitive, sectionPermissions, canSection, readOnly,
  ])

  useEffect(() => {
    if (tab && !STUDENT_HUB_TABS.some((item) => item.id === tab)) {
      navigate(`${basePath}/profile`, { replace: true })
    }
  }, [tab, basePath, navigate])

  return (
    <StudentHubProvider value={hubValue}>
      <div className="flex flex-col h-full min-h-0 -m-4 sm:-m-6 lg:-m-8">
        <div className="shrink-0 border-b border-[#D8E7F3] bg-white/90 px-4 py-4 shadow-2xs backdrop-blur-md sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {backPath ? (
                <Button size="icon" variant="ghost" onClick={() => navigate(backPath)} aria-label={backLabel}>
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              ) : null}
              <UserAvatar
                avatarUrl={student?.avatarUrl || student?.photographUrl}
                firstName={student?.firstName}
                lastName={student?.lastName}
                size="md"
                className="h-11 w-11 ring-2 ring-[#E5F5FC]"
              />
              <div className="min-w-0">
                <h1 className="text-lg font-bold tracking-tight text-[#071C3D] truncate">
                  {student ? `${student.firstName} ${student.lastName}` : 'Student hub'}
                </h1>
                <p className="text-xs text-[#4B6580] truncate">
                  {student
                    ? `${student.studentCode || student.admissionNumber} · Class ${student.class}-${student.section} · Roll ${student.rollNumber}`
                    : 'Loading…'}
                </p>
              </div>
              {student && <StudentStatusBadge status={student.status} />}
              {student && hubValue.canViewEmergencyHealth && student.bloodGroup && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                  {student.bloodGroup}
                </span>
              )}
            </div>
            {canUpdate && !readOnly && canSection('personal', 'edit') && onEdit && student && (
              <EditProfileButton size="sm" onClick={onEdit} />
            )}
          </div>

          <nav className="mt-4 flex gap-1.5 overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-1">
            {visibleTabs.map((item) => (
              <NavLink
                key={item.id}
                to={`${basePath}/${item.id}`}
                className={({ isActive }) => cn(
                  'shrink-0 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap',
                  isActive || activeTab === item.id
                    ? 'bg-[image:var(--color-brand-gradient-r)] text-white shadow-sm'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]',
                )}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          {isLoading && (
            <p className="text-sm text-[var(--color-muted)]">Loading student…</p>
          )}
          {isError && (
            <div className="space-y-2">
              <p className="text-sm text-[var(--color-danger)]">Failed to load student.</p>
              <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
            </div>
          )}
          {data && student && <Outlet />}
        </div>
      </div>
    </StudentHubProvider>
  )
}
