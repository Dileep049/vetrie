import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Building2, Camera, Mail, Phone, ShieldCheck, Sparkles } from 'lucide-react'
import authCampusPhoto from '@/assets/auth-campus-photo.jpg'
import { Badge, EditProfileButton, UserAvatar } from '@/components/ui'
import { ROLE_LABELS } from '@/constants/roles'
import { useAppBranding } from '@/features/setup/hooks/useSchoolBranding'
import type { SchoolBranding } from '@/features/setup/types'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import type { RichProfileResponse, UserRole } from '@/types/auth'

export interface GlobalProfileBannerProps {
  profile: RichProfileResponse
  onEditProfile: () => void
  onOpenPhotoModal: () => void
  secondaryAction?: ReactNode
  compact?: boolean
}

type BrandingWithCampus = SchoolBranding & {
  campusImageUrl?: string
  bannerUrl?: string
  coverImageUrl?: string
}

export function GlobalProfileBanner({
  profile,
  onEditProfile,
  onOpenPhotoModal,
  secondaryAction,
  compact = false,
}: GlobalProfileBannerProps) {
  const { user, personal, contact, account } = profile
  const { branding, appName } = useAppBranding()
  const reduceMotion = useReducedMotion()

  const role = user.role as UserRole
  const roleLabel = personal.roleLabel || ROLE_LABELS[role] || user.role
  const avatarSrc = user.avatarUrl || user.avatar || null
  const schoolName = personal.schoolName || user.schoolName || appName

  const extendedBranding = branding as BrandingWithCampus | undefined
  const extendedUser = user as typeof user & {
    campusImageUrl?: string
    schoolCampusImageUrl?: string
  }
  const customCampusPath =
    extendedBranding?.campusImageUrl ||
    extendedBranding?.bannerUrl ||
    extendedBranding?.coverImageUrl ||
    extendedUser.campusImageUrl ||
    extendedUser.schoolCampusImageUrl ||
    ''
  const campusImageSrc = resolveUploadUrl(customCampusPath) || authCampusPhoto

  const contextChip = account.employeeId
    ? `ID: ${account.employeeId}`
    : account.studentCode || account.admissionNumber
      ? `${account.studentCode || account.admissionNumber}${account.className ? ` · Class ${account.className}-${account.section || ''}` : ''}`
      : account.relation
        ? `Parent / ${account.relation}`
        : ''

  return (
    <motion.section
      aria-label="Profile overview"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.26, ease: 'easeOut' }}
      style={{ background: 'linear-gradient(135deg, var(--color-tertiary-deep) 0%, var(--color-secondary) 52%, var(--color-primary) 100%)' }}
      className="relative overflow-hidden rounded-[28px] text-white shadow-[var(--shadow-lg)] ring-1 ring-white/15"
    >
      {/* Crisp Full-Color School Campus Building Background on the Right */}
      <div className="pointer-events-none absolute inset-0 md:left-auto md:w-[58%] lg:w-[54%] overflow-hidden">
        <img
          src={campusImageSrc}
          alt={`${schoolName} campus`}
          onError={(e) => {
            if (e.currentTarget.src !== authCampusPhoto) {
              e.currentTarget.src = authCampusPhoto
            }
          }}
          className="vetriea-banner-motion h-full w-full object-cover object-[center_45%] opacity-100"
        />
        {/* Left-edge feather scrim ONLY so text stays readable on left while right school building stays 100% natural, bright & sharp */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-full md:w-[54%]"
          style={{
            background:
              'linear-gradient(90deg, var(--color-secondary) 0%, rgba(6,29,53,0.82) 34%, rgba(6,29,53,0.34) 68%, rgba(6,29,53,0) 100%)',
          }}
        />
        {/* Subtle top-left mobile scrim only for small screens where text spans full width */}
        <div
          aria-hidden="true"
          className="absolute inset-0 md:hidden"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,29,53,0.82) 0%, rgba(6,29,53,0.68) 60%, rgba(6,29,53,0.45) 100%)',
          }}
        />
      </div>

      <div
        className={`relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between ${
          compact ? 'px-5 py-5 sm:px-6' : 'p-6 sm:p-8'
        }`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center md:max-w-[66%]">
          {/* Circular User Profile Avatar with Interactive Camera Upload Trigger */}
          <div className="relative self-start sm:self-center shrink-0">
            <button
              type="button"
              onClick={onOpenPhotoModal}
              aria-label="Change or crop profile photo"
              className="group relative block cursor-pointer rounded-full p-1 bg-gradient-to-br from-[#35E8F2] via-[#00C9D2] to-white/80 shadow-xl transition-transform duration-200 hover:scale-[1.03] focus:outline-none focus:ring-2 focus:ring-[#35E8F2]"
            >
              <UserAvatar
                avatarUrl={avatarSrc}
                firstName={personal.firstName || user.firstName}
                lastName={personal.lastName || user.lastName}
                size="xl"
                className={`${
                  compact ? 'h-16 w-16 sm:h-20 sm:w-20 text-xl' : 'h-24 w-24 sm:h-28 sm:w-28 text-2xl sm:text-3xl'
                } border-4 border-[var(--color-secondary)] font-bold shadow-inner`}
              />
              <span
                className={`absolute flex items-center justify-center rounded-full border-2 border-[var(--color-secondary)] bg-white text-[var(--color-primary)] shadow-md transition-all duration-200 group-hover:scale-110 group-hover:bg-[var(--color-primary-soft)] ${
                  compact ? '-bottom-0.5 -right-0.5 h-7 w-7' : 'bottom-1 right-1 h-9 w-9'
                }`}
              >
                <Camera className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
              </span>
            </button>
          </div>

          {/* Identity & Contact Details */}
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <Badge className="border-white/30 bg-[#061D35]/65 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-[#35E8F2]" />
                {roleLabel}
              </Badge>

              <Badge className="border-white/25 bg-[#061D35]/55 px-2.5 py-1 text-xs font-medium text-white/95 backdrop-blur-xs">
                <Building2 className="mr-1.5 h-3 w-3 text-[#35E8F2]" />
                {schoolName}
              </Badge>

              {contextChip && (
                <Badge className="border-[#35E8F2]/40 bg-[#061D35]/55 px-2.5 py-1 text-xs font-medium text-[#E5F5FC] backdrop-blur-xs">
                  <Sparkles className="mr-1.5 h-3 w-3 text-[#35E8F2]" />
                  {contextChip}
                </Badge>
              )}

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold backdrop-blur-xs ${
                  account.isActive
                    ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-300/45'
                    : 'bg-amber-500/25 text-amber-100 ring-1 ring-amber-300/45'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${account.isActive ? 'bg-emerald-300' : 'bg-amber-300'}`} />
                {account.isActive ? 'Active Account' : 'Inactive'}
              </span>
            </div>

            <h1
              className={`truncate font-bold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] ${
                compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
              }`}
            >
              {personal.fullName}
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
              <span className="inline-flex items-center gap-2 min-w-0">
                <Mail className="h-4 w-4 shrink-0 text-[#35E8F2]" />
                <span className="truncate">{contact.email}</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-[#35E8F2]" />
                <span>{contact.phone || 'Mobile number not added'}</span>
              </span>
            </div>
          </div>
        </div>

        {/* High-contrast Edit Profile CTA & optional secondary action */}
        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center shrink-0">
          <EditProfileButton size={compact ? 'sm' : 'md'} onClick={onEditProfile} />
          {secondaryAction}
        </div>
      </div>
    </motion.section>
  )
}
