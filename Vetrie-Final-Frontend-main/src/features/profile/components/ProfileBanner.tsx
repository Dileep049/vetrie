import { Camera, Mail, Pencil, Phone, ShieldCheck, Sparkles } from 'lucide-react'
import authCampusPhoto from '@/assets/auth-campus-photo.jpg'
import { Badge, Button, UserAvatar } from '@/components/ui'
import { ROLE_LABELS } from '@/constants/roles'
import type { RichProfileResponse, UserRole } from '@/types/auth'

interface ProfileBannerProps {
  profile: RichProfileResponse
  onEditProfile: () => void
  onOpenPhotoModal: () => void
}

export function ProfileBanner({ profile, onEditProfile, onOpenPhotoModal }: ProfileBannerProps) {
  const { user, personal, contact, account } = profile
  const role = user.role as UserRole
  const roleLabel = personal.roleLabel || ROLE_LABELS[role] || user.role
  const avatarSrc = user.avatarUrl || user.avatar || null

  const contextChip = account.employeeId
    ? `ID: ${account.employeeId}`
    : account.studentCode || account.admissionNumber
      ? `${account.studentCode || account.admissionNumber}${account.className ? ` · Class ${account.className}-${account.section}` : ''}`
      : account.relation
        ? `Parent / ${account.relation}`
        : personal.schoolName

  return (
    <section
      aria-label="Profile overview"
      className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#061D35] via-[#083558] to-[#008C95] text-white shadow-[0_22px_55px_-16px_rgba(8,43,76,0.42)] ring-1 ring-white/15"
    >
      {/* Decorative Campus Image on the Right */}
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[42%] overflow-hidden md:block">
        <img
          src={authCampusPhoto}
          alt="Vetriea Eduverse Campus"
          className="h-full w-full object-cover object-center opacity-50 mix-blend-luminosity scale-105 transition-transform duration-700"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#073A60] via-[#073A60]/70 to-[#008C95]/25" />
      </div>

      {/* Cyan Decorative Waves */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 220"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-35"
      >
        <path
          d="M0,150 C240,85 430,210 720,130 C920,75 1060,155 1200,105 L1200,220 L0,220 Z"
          fill="url(#profileBannerWaveA)"
        />
        <path
          d="M0,175 C280,130 520,215 840,145 C1010,108 1110,165 1200,138 L1200,220 L0,220 Z"
          fill="url(#profileBannerWaveB)"
        />
        <defs>
          <linearGradient id="profileBannerWaveA" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00C9D2" stopOpacity="0.25" />
            <stop offset="55%" stopColor="#35E8F2" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#00C9D2" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id="profileBannerWaveB" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#35E8F2" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#082B4C" stopOpacity="0.05" />
          </linearGradient>
        </defs>
      </svg>

      <div className="pointer-events-none absolute -top-20 -left-20 h-60 w-60 rounded-full bg-[#00C9D2]/20 blur-3xl" />

      <div className="relative z-10 flex flex-col gap-5 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          {/* Large Circular Profile Avatar with Camera Upload Action */}
          <div className="relative self-start sm:self-center shrink-0">
            <button
              type="button"
              onClick={onOpenPhotoModal}
              aria-label="Change or crop profile photo"
              className="group relative block rounded-full p-1 bg-gradient-to-br from-[#35E8F2] via-[#00C9D2] to-white/70 shadow-xl transition-transform duration-200 hover:scale-[1.03] focus:outline-none focus:ring-2 focus:ring-[#35E8F2]"
            >
              <UserAvatar
                avatarUrl={avatarSrc}
                firstName={personal.firstName || user.firstName}
                lastName={personal.lastName || user.lastName}
                size="xl"
                className="h-24 w-24 sm:h-28 sm:w-28 border-4 border-[#082B4C] text-2xl sm:text-3xl font-bold shadow-inner"
              />
              <span className="absolute bottom-1 right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#082B4C] bg-white text-[#07547B] shadow-md transition-all duration-200 group-hover:scale-110 group-hover:bg-[#E5F5FC]">
                <Camera className="h-4 w-4" />
              </span>
            </button>
          </div>

          {/* Identity & Primary Contact */}
          <div className="min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
                <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-[#35E8F2]" />
                {roleLabel}
              </Badge>
              {contextChip && (
                <Badge className="border-[#35E8F2]/35 bg-[#00C9D2]/15 px-2.5 py-1 text-xs font-medium text-[#E5F5FC] backdrop-blur-md">
                  <Sparkles className="mr-1.5 h-3 w-3 text-[#35E8F2]" />
                  {contextChip}
                </Badge>
              )}
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold backdrop-blur-md ${
                  account.isActive
                    ? 'bg-emerald-400/20 text-emerald-100 ring-1 ring-emerald-300/35'
                    : 'bg-amber-400/20 text-amber-100 ring-1 ring-amber-300/35'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${account.isActive ? 'bg-emerald-300' : 'bg-amber-300'}`} />
                {account.isActive ? 'Active Account' : 'Inactive'}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl truncate">
              {personal.fullName}
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[#DCEFF8]">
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

        {/* Top-right Edit Profile CTA */}
        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-start shrink-0">
          <Button
            type="button"
            onClick={onEditProfile}
            className="gap-2 rounded-xl border border-white/25 bg-white text-[#082B4C] shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#E5F5FC] hover:text-[#061D35]"
          >
            <Pencil className="h-4 w-4 text-[#008C95]" />
            Edit Profile
          </Button>
        </div>
      </div>
    </section>
  )
}
