import { motion, useReducedMotion } from 'framer-motion'
import { Building2, MapPin } from 'lucide-react'
import campusPhoto from '@/assets/auth-campus-photo.jpg'
import { APP_NAME } from '@/constants/app'
import type { SchoolPortalInfo } from '@/types/auth'
import { formatSchoolDisplayName } from '@/utils/formatSchoolName'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import '@/pages/auth/LoginPage.css'

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'SC'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

export function SchoolPortalBrandLogo({
  school,
  size = 'lg',
  variant = 'hero',
  className = '',
}: {
  school: SchoolPortalInfo
  size?: 'sm' | 'md' | 'lg'
  variant?: 'hero' | 'card'
  className?: string
}) {
  const resolvedLogo = resolveUploadUrl(school.logoUrl)
  const displayName = formatSchoolDisplayName(school.name)
  const isHero = variant === 'hero'
  const imgBox =
    size === 'lg'
      ? 'h-14 w-14 rounded-2xl'
      : size === 'md'
        ? 'h-12 w-12 rounded-xl'
        : 'h-9 w-9 rounded-lg'

  return (
    <div
      className={`inline-flex ${isHero ? 'items-center gap-3.5 text-left' : 'flex-col items-center text-center'} select-none ${className}`}
    >
      {resolvedLogo ? (
        <img
          src={resolvedLogo}
          alt={`${displayName || school.name} logo`}
          className={`${imgBox} shrink-0 border border-white/60 bg-white object-contain p-1 shadow-md`}
          draggable={false}
        />
      ) : (
        <div
          className={`${imgBox} flex shrink-0 items-center justify-center border shadow-md ${
            isHero
              ? 'border-white/35 bg-white/15 text-white backdrop-blur-sm'
              : 'border-[#CBE7F6] bg-gradient-to-br from-[#061D35] via-[#082B4C] to-[#008C95] text-white'
          }`}
        >
          {displayName.trim() ? (
            <span className="text-base font-extrabold tracking-tight">
              {getInitials(displayName)}
            </span>
          ) : (
            <Building2 className="h-6 w-6" />
          )}
        </div>
      )}

      <div className={isHero ? 'min-w-0' : 'mt-2 flex flex-col items-center'}>
        <span
          className={
            isHero
              ? 'block max-w-[320px] truncate text-[17px] font-bold tracking-[-0.015em] text-white drop-shadow-[0_2px_10px_rgba(4,20,44,0.65)]'
              : 'block max-w-[320px] text-lg font-extrabold tracking-[-0.02em] text-[#071C3D]'
          }
        >
          {displayName || school.name}
        </span>
        {!isHero && (
          <span className="vetriea-brand-pill mt-1 inline-flex items-center justify-center rounded-full px-3.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white">
            SCHOOL PORTAL
          </span>
        )}
      </div>
    </div>
  )
}

export function VetrieaBrandLogo({
  size = 'lg',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const imgSize =
    size === 'lg'
      ? 'h-[clamp(44px,6.2dvh,64px)]'
      : size === 'md'
        ? 'h-[clamp(34px,4.5dvh,46px)]'
        : 'h-9'

  const pillSize =
    size === 'lg'
      ? 'mt-2 px-4 py-1 text-[11px] tracking-[0.22em]'
      : 'mt-1.5 px-3.5 py-0.5 text-[10px] tracking-[0.2em]'

  return (
    <div className={`inline-flex flex-col items-center select-none ${className}`}>
      <img
        src="/vetriea-logo.png"
        alt="Vetriea Eduverse"
        className={`${imgSize} w-auto object-contain drop-shadow-[0_2px_10px_rgba(255,255,255,0.45)]`}
        draggable={false}
      />
      <span
        className={`vetriea-brand-pill inline-flex items-center justify-center rounded-full font-semibold uppercase text-white ${pillSize}`}
      >
        EDUVERSE
      </span>
    </div>
  )
}

export function AuthLayout({
  children,
  schoolPortal,
}: {
  children: React.ReactNode
  schoolPortal?: SchoolPortalInfo | null
}) {
  const reduceMotion = useReducedMotion()
  const uploadedSchoolBanner = resolveUploadUrl(schoolPortal?.bannerImageUrl)
  const resolvedBanner = schoolPortal ? uploadedSchoolBanner : campusPhoto
  const schoolDisplayName = formatSchoolDisplayName(schoolPortal?.name)
  const formattedWelcomeMessage =
    schoolPortal &&
    ((schoolPortal.welcomeMessage && schoolDisplayName && schoolDisplayName !== schoolPortal.name
      ? schoolPortal.welcomeMessage.split(schoolPortal.name).join(schoolDisplayName)
      : schoolPortal.welcomeMessage) ||
      `Sign in to connect with teachers, classes, families, and campus operations at ${schoolDisplayName || schoolPortal.name}.`)
  const locationLine = [schoolPortal?.city, schoolPortal?.state, schoolPortal?.country]
    .filter(Boolean)
    .join(', ')

  return (
    <main className="vetriea-login-shell relative min-h-dvh w-full">
      {/* Desktop Left Campus Photo / Neutral School Backdrop Layer (clipped on the right by the layered SVG S-curve) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-[44%] overflow-hidden min-[1180px]:block"
      >
        {resolvedBanner ? (
          <img
            src={resolvedBanner}
            alt=""
            fetchPriority="high"
            className={
              schoolPortal
                ? 'vetriea-banner-motion h-full w-full object-cover object-center brightness-[1.06] contrast-[1.05] saturate-[1.06]'
                : 'vetriea-banner-motion h-full w-full object-cover object-bottom'
            }
          />
        ) : (
          <div
            className="vetriea-banner-motion h-full w-full"
            style={{
              background:
                'radial-gradient(circle at 22% 24%, rgba(53, 232, 242, 0.28) 0%, rgba(11, 86, 126, 0) 52%), radial-gradient(circle at 78% 72%, rgba(0, 180, 200, 0.24) 0%, rgba(6, 43, 85, 0) 54%), linear-gradient(155deg, #062245 0%, #07416B 48%, #00748B 100%)',
            }}
          />
        )}
        {/* Top dark scrim for school portals vs. soft cloud-sky highlight behind top Vetriea logo */}
        <div
          className="absolute inset-x-0 top-0 h-[36%]"
          style={{
            background: schoolPortal
              ? 'linear-gradient(180deg, rgba(6, 30, 62, 0.72) 0%, rgba(6, 35, 70, 0.34) 58%, rgba(6, 43, 85, 0) 100%)'
              : 'radial-gradient(ellipse 75% 75% at 43% 44%, rgba(255, 255, 255, 0.78) 0%, rgba(208, 237, 255, 0.45) 54%, rgba(75, 152, 219, 0.08) 100%)',
          }}
        />
        {/* Deep navy gradient overlay behind headline and description */}
        <div
          className="absolute inset-0"
          style={{
            background: schoolPortal
              ? 'linear-gradient(180deg, rgba(6, 30, 62, 0.32) 0%, rgba(6, 38, 76, 0.44) 30%, rgba(6, 43, 85, 0.72) 55%, rgba(7, 66, 108, 0.62) 78%, rgba(0, 125, 145, 0.38) 100%)'
              : 'linear-gradient(180deg, rgba(6, 43, 85, 0.14) 0%, rgba(6, 43, 85, 0.36) 24%, rgba(6, 43, 85, 0.82) 44%, rgba(7, 66, 108, 0.84) 64%, rgba(6, 43, 85, 0.48) 82%, rgba(0, 125, 145, 0.36) 100%)',
          }}
        />
        {/* Decorative bottom teal wave shapes across the left campus column */}
        <svg
          viewBox="0 0 800 220"
          preserveAspectRatio="none"
          className="vetriea-wave-drift pointer-events-none absolute inset-x-0 bottom-0 h-[150px] w-full"
        >
          <path
            d="M0,120 C170,65 340,175 530,115 C655,75 740,95 800,125 L800,220 L0,220 Z"
            fill="rgba(0, 201, 204, 0.24)"
          />
          <path
            d="M0,152 C190,198 370,112 560,154 C675,180 745,160 800,145 L800,220 L0,220 Z"
            fill="rgba(7, 84, 123, 0.48)"
          />
          <path
            d="M0,178 C210,146 410,208 615,172 C700,157 760,168 800,180 L800,220 L0,220 Z"
            fill="rgba(53, 232, 242, 0.22)"
          />
        </svg>
      </div>

      {/* Desktop Layered S-Shaped Turquoise SVG Wave Divider */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[2] hidden overflow-hidden min-[1180px]:block"
      >
        <svg
          viewBox="0 0 1648 928"
          preserveAspectRatio="none"
          className="h-full w-full"
        >
          <defs>
            <linearGradient id="vetriea-canvas-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#DFF4FC" />
              <stop offset="52%" stopColor="#EFFAFE" />
              <stop offset="100%" stopColor="#D7F2FA" />
            </linearGradient>

            <linearGradient id="vetriea-outer-wave" x1="0%" y1="15%" x2="100%" y2="85%">
              <stop offset="0%" stopColor="#16D2DE" stopOpacity="0.88" />
              <stop offset="32%" stopColor="#5BE9F2" stopOpacity="0.62" />
              <stop offset="68%" stopColor="#B8F4FA" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#E5F5FC" stopOpacity="0" />
            </linearGradient>

            <linearGradient id="vetriea-mid-wave" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0987A3" stopOpacity="0.92" />
              <stop offset="50%" stopColor="#05A4B5" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#72EDF5" stopOpacity="0.22" />
            </linearGradient>

            <linearGradient id="vetriea-dark-ribbon" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#063B63" />
              <stop offset="48%" stopColor="#07547B" />
              <stop offset="100%" stopColor="#007D91" />
            </linearGradient>

            <linearGradient id="vetriea-cyan-edge" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#4AF3FA" />
              <stop offset="50%" stopColor="#1CE0EA" />
              <stop offset="100%" stopColor="#65F5FB" />
            </linearGradient>

            <filter id="vetriea-aqua-glow" x="-15%" y="-5%" width="140%" height="110%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Right-side ice-blue canvas masked cleanly along the inner S-curve */}
          <path
            d="M 556,0 C 594,168 534,332 558,506 C 578,654 576,796 572,928 L 1648,928 L 1648,0 Z"
            fill="url(#vetriea-canvas-bg)"
          />

          {/* Wide turquoise outer gradient sweep extending behind the middle login card */}
          <g className="vetriea-wave-drift">
            <path
              d="M 556,0 C 594,168 534,332 558,506 C 578,654 576,796 572,928 L 892,928 C 824,820 778,690 742,510 C 708,334 686,162 632,0 Z"
              fill="url(#vetriea-outer-wave)"
            />
            <path
              d="M 556,0 C 594,168 534,332 558,506 C 578,654 576,796 572,928 L 716,928 C 686,796 664,650 644,492 C 624,330 622,165 604,0 Z"
              fill="url(#vetriea-mid-wave)"
              className="vetriea-glow-pulse"
            />
          </g>

          {/* Dark teal inner S-shaped ribbon */}
          <path
            d="M 526,0 C 492,162 484,326 508,498 C 528,644 532,790 544,928 L 574,928 C 578,796 578,654 558,506 C 534,332 594,168 558,0 Z"
            fill="url(#vetriea-dark-ribbon)"
          />

          {/* Bright cyan glowing curved highlight edge */}
          <path
            d="M 558,0 C 594,168 534,332 558,506 C 578,654 578,796 574,928"
            fill="none"
            stroke="url(#vetriea-cyan-edge)"
            strokeWidth="4.5"
            filter="url(#vetriea-aqua-glow)"
          />
        </svg>
      </div>

      {/* Tablet / Mobile ambient campus / neutral turquoise backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden min-[1180px]:hidden"
      >
        {resolvedBanner ? (
          <img
            src={resolvedBanner}
            alt=""
            className="vetriea-banner-motion h-full w-full object-cover object-center opacity-25"
          />
        ) : (
          <div
            className="vetriea-banner-motion h-full w-full opacity-35"
            style={{
              background:
                'radial-gradient(circle at 25% 25%, rgba(53, 232, 242, 0.35) 0%, transparent 55%), linear-gradient(135deg, #072A54 0%, #07547B 55%, #008C9E 100%)',
            }}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(229, 245, 252, 0.35) 0%, rgba(229, 245, 252, 0.85) 65%, #e5f5fc 100%)',
          }}
        />
      </div>

      {/* Main Responsive Layout */}
      <div className="relative z-10 flex min-h-dvh w-full flex-col min-[1180px]:h-dvh min-[1180px]:flex-row min-[1180px]:items-stretch">
        {/* Left Branding Column (~34.2% on desktop) */}
        <section
          aria-label={schoolPortal ? schoolPortal.name : APP_NAME}
          className="hidden shrink-0 flex-col justify-between px-[clamp(26px,2.5vw,44px)] py-[clamp(24px,3.2dvh,42px)] min-[1180px]:flex min-[1180px]:w-[34.2%]"
        >
          {/* Top-Left Brand Logo */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.45, ease: 'easeOut' }}
            className="flex justify-start pt-[clamp(10px,2.6dvh,32px)]"
          >
            {schoolPortal ? (
              <SchoolPortalBrandLogo school={schoolPortal} size="lg" variant="hero" />
            ) : (
              <VetrieaBrandLogo size="lg" />
            )}
          </motion.div>

          {/* Left Hero Heading & Description */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.55, delay: 0.08, ease: 'easeOut' }}
            className="my-auto max-w-[460px] pr-[clamp(14px,2vw,34px)]"
          >
            {schoolPortal ? (
              <>
                <h1 className="text-[clamp(28px,2.45vw,42px)] leading-[1.16] tracking-[-0.02em] drop-shadow-[0_2px_14px_rgba(3,18,40,0.62)]">
                  <span className="block font-medium text-white">Welcome to</span>
                  <span className="mt-0.5 block bg-gradient-to-r from-[#2CE6DF] via-[#35E8F2] to-[#9DF9FF] bg-clip-text font-bold text-transparent">
                    {schoolDisplayName || schoolPortal.name}
                  </span>
                </h1>

                <p className="mt-[clamp(12px,1.7dvh,18px)] max-w-[420px] text-[clamp(14px,1.08vw,16.5px)] font-normal leading-[1.55] text-white/92 drop-shadow-[0_1px_8px_rgba(4,24,52,0.5)]">
                  {formattedWelcomeMessage}
                </p>

                {locationLine && (
                  <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium text-white/90 backdrop-blur-sm">
                    <MapPin className="h-3.5 w-3.5 text-[#35E8F2]" />
                    <span>{locationLine}</span>
                  </div>
                )}
              </>
            ) : (
              <>
                <h1 className="text-[clamp(30px,2.65vw,44px)] font-bold leading-[1.12] tracking-[-0.02em] text-white drop-shadow-[0_2px_12px_rgba(4,24,52,0.42)]">
                  Your school,
                  <br />
                  <span className="text-[#35E8F2]">connected.</span>
                </h1>

                <p className="mt-[clamp(12px,1.7dvh,18px)] max-w-[420px] text-[clamp(14px,1.08vw,17px)] font-normal leading-[1.5] text-white/92 drop-shadow-[0_1px_6px_rgba(4,24,52,0.35)]">
                  A unified platform to manage your school, people, and learning.
                </p>
              </>
            )}
          </motion.div>

          {/* Bottom spacer above decorative teal wave shapes */}
          <div className="h-[clamp(96px,16dvh,170px)] shrink-0" aria-hidden="true" />
        </section>

        {/* Middle & Right Interactive Sections (~65.8% on desktop) */}
        <section className="flex min-w-0 flex-1 flex-col items-center justify-center px-4 py-6 sm:px-6 sm:py-8 min-[1180px]:flex-row min-[1180px]:items-center min-[1180px]:justify-start min-[1180px]:py-0 min-[1180px]:pl-[clamp(10px,1.3vw,26px)] min-[1180px]:pr-[clamp(14px,2vw,40px)]">
          {/* Mobile / Tablet Brand Header above Login Card */}
          <div className="mb-5 flex max-w-full flex-col items-center px-2 text-center min-[1180px]:hidden">
            {schoolPortal ? (
              <>
                <SchoolPortalBrandLogo school={schoolPortal} size="md" variant="card" />
                <p className="mt-2.5 max-w-md text-xs font-medium text-[#425D78] sm:text-sm">
                  {formattedWelcomeMessage || `Sign in to ${schoolDisplayName || schoolPortal.name}`}
                </p>
              </>
            ) : (
              <>
                <VetrieaBrandLogo size="md" />
                <p className="mt-2.5 max-w-md text-xs font-medium text-[#425D78] sm:text-sm">
                  Every part of your campus, moving together in {APP_NAME}.
                </p>
              </>
            )}
          </div>

          {children}
        </section>
      </div>
    </main>
  )
}
