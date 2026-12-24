import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { APP_NAME } from '@/constants/app'
import { ROLE_LABELS } from '@/constants/roles'
import type { RichProfileResponse, UserRole } from '@/types/auth'
import { useStaff } from '@/features/school/hooks/useSchool'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaffDuties, useSubjects, useWorkload } from '@/features/setup/hooks/useSetupData'
import { authService } from '@/services/authService'
import { GlobalProfileBanner } from '@/features/profile/components/GlobalProfileBanner'
import { ProfileTabsView } from '@/features/profile/components/ProfileTabsView'
import { EditProfileModal } from '@/features/profile/components/EditProfileModal'
import { ProfilePhotoCropModal } from '@/features/profile/components/ProfilePhotoCropModal'

export default function ProfilePage() {
  const { user, uploadAvatar, removeAvatar, updateProfile } = useAuth()
  const qc = useQueryClient()
  const [editOpen, setEditOpen] = useState(false)
  const [photoModalOpen, setPhotoModalOpen] = useState(false)

  const scope = useTenantScope()
  const isSchoolStaff = Boolean(user && !['student', 'parent', 'super_admin'].includes(user.role))
  const { data: staffData } = useStaff(isSchoolStaff ? { ...scope, limit: 100 } : { limit: 1 })
  const { data: workload = [] } = useWorkload()
  const { data: subjects = [] } = useSubjects()
  const { data: duties = [] } = useStaffDuties()

  const { data: richProfile } = useQuery({
    queryKey: ['auth', 'rich-profile', user?.id],
    queryFn: () => authService.getRichProfile(),
    enabled: Boolean(user),
  })

  const myStaffRecord = useMemo(() => {
    if (!user || !isSchoolStaff || !staffData?.data) return undefined
    const email = user.email.toLowerCase()
    const full = `${user.firstName} ${user.lastName}`.trim().toLowerCase()
    return staffData.data.find(
      (s) => s.email.toLowerCase() === email || `${s.firstName} ${s.lastName}`.trim().toLowerCase() === full,
    )
  }, [user, isSchoolStaff, staffData])

  const myLessons = useMemo(() => {
    if (!myStaffRecord) return []
    const subMap = new Map(subjects.map((s) => [s.id, s]))
    return workload.flatMap((w) => {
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
        return [
          {
            key: w.id,
            subjectName: sub.name,
            subjectCode: sub.code,
            lessons: w.totalLessons || w.hoursPerWeek,
            note: 'Primary teacher',
          },
        ]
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
  const roleLabel = ROLE_LABELS[role] || user.role
  const showTenantId = ['super_admin', 'admin', 'principal', 'hr'].includes(user.role)

  const baseProfile: RichProfileResponse = richProfile ?? {
    user,
    personal: {
      fullName: `${user.firstName} ${user.lastName}`.trim() || user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role,
      roleLabel,
      roleDescription: '',
      schoolName: user.schoolName ?? (user.role === 'super_admin' ? `${APP_NAME} Platform Administration` : 'Not Assigned'),
      department: user.department || myStaffRecord?.department || 'General',
      designation: user.designation || myStaffRecord?.designation || roleLabel,
      gender: user.gender || '',
      dateOfBirth: user.dateOfBirth || '',
      tenantId: showTenantId ? user.tenantId || 'Global' : undefined,
      showTenantId,
    },
    contact: {
      email: user.email,
      phone: user.phone || myStaffRecord?.phone || '',
      alternatePhone: user.alternatePhone || '',
      address: user.address || myStaffRecord?.address || '',
      city: user.city || myStaffRecord?.city || '',
      state: user.state || myStaffRecord?.state || '',
      pincode: user.pincode || '',
    },
    account: {
      id: user.id,
      status: myStaffRecord?.status || (user.isActive ? 'active' : 'inactive'),
      isActive: user.isActive,
      joiningDate: myStaffRecord?.joiningDate || user.createdAt,
      lastLogin: user.lastLogin,
      createdAt: user.createdAt,
      employeeId: myStaffRecord?.employeeId,
      staffCategory: myStaffRecord?.staffCategory,
      academicRoles: myStaffRecord?.academicRoles ?? [],
      reportingManagerName: myStaffRecord?.reportingManagerName,
    },
  }

  // Keep banner avatar instantaneously synced with Redux auth.user after upload/remove
  const effectiveProfile: RichProfileResponse = {
    ...baseProfile,
    user: {
      ...baseProfile.user,
      avatarUrl: user.avatarUrl !== undefined ? user.avatarUrl : baseProfile.user.avatarUrl,
      avatar: user.avatarUrl === null ? undefined : (user.avatar ?? baseProfile.user.avatar),
    },
  }

  const refreshProfileData = () => {
    qc.invalidateQueries({ queryKey: ['auth', 'rich-profile'] })
    qc.invalidateQueries({ queryKey: ['auth', 'profile-activity'] })
    qc.invalidateQueries({ queryKey: ['school'] })
    qc.invalidateQueries({ queryKey: ['students'] })
    qc.invalidateQueries({ queryKey: ['student'] })
  }

  return (
    <div className="space-y-6 pb-8">
      <GlobalProfileBanner
        profile={effectiveProfile}
        onEditProfile={() => setEditOpen(true)}
        onOpenPhotoModal={() => setPhotoModalOpen(true)}
      />

      <ProfileTabsView
        profile={effectiveProfile}
        myLessons={isSchoolStaff ? myLessons : []}
        myDuties={isSchoolStaff ? myDuties : []}
        onEditProfile={() => setEditOpen(true)}
      />

      <EditProfileModal
        open={editOpen}
        onOpenChange={setEditOpen}
        profile={effectiveProfile}
        onSave={async (payload) => {
          const updated = await updateProfile(payload)
          refreshProfileData()
          return updated
        }}
      />

      <ProfilePhotoCropModal
        open={photoModalOpen}
        onOpenChange={setPhotoModalOpen}
        currentAvatarUrl={effectiveProfile.user.avatarUrl || effectiveProfile.user.avatar || null}
        onUpload={async (payload, onUploadProgress) => {
          const res = await uploadAvatar(payload, onUploadProgress)
          refreshProfileData()
          return res
        }}
        onRemove={async () => {
          const res = await removeAvatar()
          refreshProfileData()
          return res
        }}
      />
    </div>
  )
}
