import { useEffect, useMemo } from 'react'
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil } from 'lucide-react'
import { useStudentProfile } from '../../hooks/useSchool'
import { StudentStatusBadge } from '../StatusBadges'
import { StudentHubProvider } from './StudentHubContext'
import { Button, UserAvatar } from '@/components/ui'
import { cn } from '@/utils/cn'

export const STUDENT_HUB_TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'enrollment', label: 'Academic Enrollment' },
  { id: 'documents', label: 'Documents' },
  { id: 'tracking', label: 'Academic Tracking' },
  { id: 'communication', label: 'Communication' },
  { id: 'discipline', label: 'Discipline & Behaviour' },
  { id: 'health', label: 'Health' },
  { id: 'finance', label: 'Finance' },
  { id: 'status', label: 'Status' },
] as const

export type StudentHubTabId = typeof STUDENT_HUB_TABS[number]['id']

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

  const hubValue = useMemo(() => {
    const canViewEmergencyHealth = Boolean(data?.canViewEmergencyHealth)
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
      readOnly,
    }
  }, [
    studentId, basePath, data, isLoading, isError, refetch,
    canUpdate, canManageSensitive, readOnly,
  ])

  useEffect(() => {
    if (tab && !STUDENT_HUB_TABS.some((item) => item.id === tab)) {
      navigate(`${basePath}/profile`, { replace: true })
    }
  }, [tab, basePath, navigate])

  return (
    <StudentHubProvider value={hubValue}>
      <div className="flex flex-col h-full min-h-0 -m-4 sm:-m-6 lg:-m-8">
        <div className="shrink-0 border-b border-[var(--color-border)] bg-[var(--color-card)] px-4 py-3 sm:px-6">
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
                className="h-11 w-11"
              />
              <div className="min-w-0">
                <h1 className="text-lg font-semibold truncate">
                  {student ? `${student.firstName} ${student.lastName}` : 'Student hub'}
                </h1>
                <p className="text-xs text-[var(--color-muted)] truncate">
                  {student
                    ? `${student.studentCode || student.admissionNumber} · Class ${student.class}-${student.section} · Roll ${student.rollNumber}`
                    : 'Loading…'}
                </p>
              </div>
              {student && <StudentStatusBadge status={student.status} />}
              {student && hubValue.canViewEmergencyHealth && student.bloodGroup && (
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/20">
                  {student.bloodGroup}
                </span>
              )}
            </div>
            {canUpdate && !readOnly && onEdit && student && (
              <Button size="sm" variant="outline" onClick={onEdit}>
                <Pencil className="h-3.5 w-3.5 mr-1" /> Edit profile
              </Button>
            )}
          </div>

          <nav className="mt-4 flex gap-1 overflow-x-auto pb-1 -mx-1 px-1">
            {STUDENT_HUB_TABS.map((item) => (
              <NavLink
                key={item.id}
                to={`${basePath}/${item.id}`}
                className={({ isActive }) => cn(
                  'shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap',
                  isActive || activeTab === item.id
                    ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)]'
                    : 'text-[var(--color-muted)] hover:bg-[var(--color-muted)]/10 hover:text-[var(--color-foreground)]',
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
