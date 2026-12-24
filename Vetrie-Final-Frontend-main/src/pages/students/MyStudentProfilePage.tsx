import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Settings2 } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useMyStudentProfile } from '@/features/school/hooks/useSchool'
import { StudentProfileView } from '@/features/school/components/StudentProfileView'
import { GlobalProfileBanner } from '@/features/profile/components/GlobalProfileBanner'
import { EditProfileModal } from '@/features/profile/components/EditProfileModal'
import { ProfilePhotoCropModal } from '@/features/profile/components/ProfilePhotoCropModal'
import { Button } from '@/components/ui'
import { ROLE_LABELS } from '@/constants/roles'
import { APP_NAME } from '@/constants/app'
import { authService } from '@/services/authService'
import type { RichProfileResponse, UserRole } from '@/types/auth'

export default function MyStudentProfilePage() {
  const { user, uploadAvatar, removeAvatar, updateProfile } = useAuth()
  const qc = useQueryClient()
  const { data, isLoading, isError, refetch } = useMyStudentProfile()
  const [editOpen, setEditOpen] = useState(false)
  const [photoModalOpen, setPhotoModalOpen] = useState(false)

  const { data: richProfile } = useQuery({
    queryKey: ['auth', 'rich-profile', user?.id],
    queryFn: () => authService.getRichProfile(),
    enabled: Boolean(user),
  })

  const student = data?.student
  const effectiveFirstName = student?.firstName || user?.firstName || ''
  const effectiveLastName = student?.lastName || user?.lastName || ''
  const effectiveAvatar =
    user?.avatarUrl || user?.avatar || student?.avatarUrl || student?.photographUrl || null

  const fallbackProfile: RichProfileResponse | null = useMemo(() => {
    if (!user) return null
    const role = user.role as UserRole
    return {
      user: {
        ...user,
        avatarUrl: effectiveAvatar,
        avatar: effectiveAvatar ?? undefined,
      },
      personal: {
        fullName: `${effectiveFirstName} ${effectiveLastName}`.trim() || user.email,
        firstName: effectiveFirstName,
        lastName: effectiveLastName,
        role,
        roleLabel: ROLE_LABELS[role] || 'Student',
        roleDescription: '',
        schoolName: user.schoolName || `${APP_NAME} Campus`,
        department: student ? `Class ${student.class}-${student.section}` : 'Student',
        designation: 'Student',
        gender: student?.gender || user.gender || '',
        dateOfBirth: student?.dateOfBirth || user.dateOfBirth || '',
        showTenantId: false,
      },
      contact: {
        email: student?.email || user.email,
        phone: student?.phone || user.phone || '',
        alternatePhone: user.alternatePhone || '',
        address: student?.address || user.address || '',
        city: student?.city || user.city || '',
        state: student?.state || user.state || '',
        pincode: student?.pincode || user.pincode || '',
      },
      account: {
        id: user.id,
        status: student?.status || 'active',
        isActive: user.isActive,
        joiningDate: student?.enrollmentDate || user.createdAt,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt,
        studentCode: student?.studentCode,
        admissionNumber: student?.admissionNumber,
        rollNumber: student?.rollNumber,
        className: student?.class,
        section: student?.section,
      },
    }
  }, [user, student, effectiveFirstName, effectiveLastName, effectiveAvatar])

  const baseProfile = richProfile ?? fallbackProfile
  const effectiveProfile = baseProfile
    ? {
        ...baseProfile,
        user: {
          ...baseProfile.user,
          avatarUrl: effectiveAvatar,
          avatar: effectiveAvatar ?? undefined,
        },
      }
    : null

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['auth', 'rich-profile'] })
    qc.invalidateQueries({ queryKey: ['student'] })
    qc.invalidateQueries({ queryKey: ['students'] })
    qc.invalidateQueries({ queryKey: ['school'] })
  }

  return (
    <div className="flex flex-col h-full min-h-0 space-y-4">
      {effectiveProfile && (
        <GlobalProfileBanner
          profile={effectiveProfile}
          compact
          onEditProfile={() => setEditOpen(true)}
          onOpenPhotoModal={() => setPhotoModalOpen(true)}
          secondaryAction={
            <Button
              asChild
              size="sm"
              className="gap-1.5 rounded-xl border border-white/50 bg-[#061D35]/75 text-white shadow-md backdrop-blur-xs hover:bg-[#061D35]/90"
            >
              <Link to="/profile">
                <Settings2 className="h-3.5 w-3.5" />
                Account &amp; Security
              </Link>
            </Button>
          }
        />
      )}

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

      {effectiveProfile && (
        <>
          <EditProfileModal
            open={editOpen}
            onOpenChange={setEditOpen}
            profile={effectiveProfile}
            onSave={async (payload) => {
              const updated = await updateProfile(payload)
              refreshAll()
              return updated
            }}
          />
          <ProfilePhotoCropModal
            open={photoModalOpen}
            onOpenChange={setPhotoModalOpen}
            currentAvatarUrl={effectiveAvatar}
            onUpload={async (payload, onUploadProgress) => {
              const res = await uploadAvatar(payload, onUploadProgress)
              refreshAll()
              return res
            }}
            onRemove={async () => {
              const res = await removeAvatar()
              refreshAll()
              return res
            }}
          />
        </>
      )}
    </div>
  )
}
