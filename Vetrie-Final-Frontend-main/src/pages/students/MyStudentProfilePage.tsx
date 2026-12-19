import { useMemo } from 'react'
import { useMyStudentProfile } from '@/features/school/hooks/useSchool'
import { StudentProfileView } from '@/features/school/components/StudentProfileView'
import { StudentStatusBadge } from '@/features/school/components/StatusBadges'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { Avatar, AvatarFallback, AvatarImage, Button } from '@/components/ui'

export default function MyStudentProfilePage() {
  const { data, isLoading, isError, refetch } = useMyStudentProfile()

  const student = data?.student
  const initials = useMemo(() => {
    if (!student) return '?'
    return `${student.firstName?.[0] || ''}${student.lastName?.[0] || ''}`
  }, [student])

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-start justify-between gap-3 border-b border-[#D8E7F3] bg-white/90 px-4 py-4 shrink-0 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar className="h-12 w-12 ring-2 ring-[#E5F5FC]">
            {student?.photographUrl && (
              <AvatarImage src={resolveUploadUrl(student.photographUrl)} alt="" />
            )}
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-[#071C3D] truncate">
              {student ? `${student.firstName} ${student.lastName}` : 'My Student Profile'}
            </h1>
            <p className="text-xs text-[#4B6580] truncate">
              {student
                ? `${student.studentCode || student.admissionNumber} · Class ${student.class}-${student.section} · Roll ${student.rollNumber}`
                : 'Loading your profile…'}
            </p>
          </div>
          {student && <StudentStatusBadge status={student.status} />}
        </div>
      </div>

      {isLoading && (
        <div className="flex-1 flex items-center justify-center text-sm text-[var(--color-muted)]">
          Loading profile…
        </div>
      )}
      {isError && (
        <div className="flex-1 flex flex-col items-center justify-center gap-2 text-sm">
          <p className="text-[var(--color-danger)]">Failed to load your student profile.</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
        </div>
      )}
      {data && student && (
        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
          <StudentProfileView data={data} canUpdate={false} canManageSensitive={false} />
        </div>
      )}
    </div>
  )
}
