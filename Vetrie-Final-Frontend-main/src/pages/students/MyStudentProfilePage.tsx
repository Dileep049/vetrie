import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, GraduationCap, Mail, Pencil, Phone, Settings2 } from 'lucide-react'
import authCampusPhoto from '@/assets/auth-campus-photo.jpg'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useMyStudentProfile } from '@/features/school/hooks/useSchool'
import { StudentProfileView } from '@/features/school/components/StudentProfileView'
import { StudentStatusBadge } from '@/features/school/components/StatusBadges'
import { EditProfileModal } from '@/features/profile/components/EditProfileModal'
import { ProfilePhotoCropModal } from '@/features/profile/components/ProfilePhotoCropModal'
import { Badge, Button, UserAvatar } from '@/components/ui'
import { ROLE_LABELS } from '@/constants/roles'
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
        schoolName: user.schoolName || 'Vetriea Eduverse Campus',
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

  const effectiveProfile = richProfile ?? fallbackProfile

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['auth', 'rich-profile'] })
    qc.invalidateQueries({ queryKey: ['student'] })
    qc.invalidateQueries({ queryKey: ['students'] })
    qc.invalidateQueries({ queryKey: ['school'] })
  }

  return (
    <div className="flex flex-col h-full min-h-0 space-y-4">
      <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#061D35] via-[#083558] to-[#008C95] px-5 py-5 text-white shadow-[0_18px_42px_-16px_rgba(8,43,76,0.42)] shrink-0">
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[36%] overflow-hidden md:block">
          <img
            src={authCampusPhoto}
            alt="Campus"
            className="h-full w-full object-cover opacity-45 mix-blend-luminosity"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#073A60] via-[#073A60]/70 to-transparent" />
        </div>

        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => setPhotoModalOpen(true)}
              aria-label="Update student profile photo"
              className="group relative shrink-0 rounded-full p-0.5 bg-gradient-to-br from-[#35E8F2] to-white/70 transition-transform hover:scale-105"
            >
              <UserAvatar
                avatarUrl={effectiveAvatar}
                firstName={effectiveFirstName}
                lastName={effectiveLastName}
                size="xl"
                className="h-16 w-16 border-2 border-[#082B4C] text-lg font-bold"
              />
              <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border border-[#082B4C] bg-white text-[#07547B] shadow">
                <Camera className="h-3.5 w-3.5" />
              </span>
            </button>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="border-white/25 bg-white/15 text-white">
                  <GraduationCap className="mr-1.5 h-3.5 w-3.5 text-[#35E8F2]" />
                  Student Portal
                </Badge>
                {student && <StudentStatusBadge status={student.status} />}
              </div>
              <h1 className="text-xl font-bold tracking-tight text-white truncate">
                {student ? `${student.firstName} ${student.lastName}` : effectiveProfile?.personal.fullName || 'My Student Profile'}
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#DCEFF8]">
                {student && (
                  <span>
                    {student.studentCode || student.admissionNumber} · Class {student.class}-{student.section} · Roll {student.rollNumber}
                  </span>
                )}
                {effectiveProfile?.contact.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-[#35E8F2]" />
                    {effectiveProfile.contact.email}
                  </span>
                )}
                {effectiveProfile?.contact.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-[#35E8F2]" />
                    {effectiveProfile.contact.phone}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={() => setEditOpen(true)}
              className="gap-1.5 bg-white text-[#082B4C] hover:bg-[#E5F5FC]"
            >
              <Pencil className="h-3.5 w-3.5 text-[#008C95]" />
              Edit Profile
            </Button>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="gap-1.5 border-white/30 bg-white/10 text-white hover:bg-white/20"
            >
              <Link to="/profile">
                <Settings2 className="h-3.5 w-3.5" />
                Account &amp; Security
              </Link>
            </Button>
          </div>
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
            onUpload={async (payload) => {
              const res = await uploadAvatar(payload)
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
