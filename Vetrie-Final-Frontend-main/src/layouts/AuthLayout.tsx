import { BarChart2, GraduationCap, ShieldCheck } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import campusPhoto from '@/assets/auth-campus-photo.jpg'
import { APP_NAME } from '@/constants/app'
import '@/pages/auth/LoginPage.css'

const platformFeatures = [
  {
    icon: GraduationCap,
    label: 'One Connected Campus',
    floatClass: 'vetriea-float-1',
  },
  {
    icon: BarChart2,
    label: 'Insights in Real Time',
    floatClass: 'vetriea-float-2',
  },
  {
    icon: ShieldCheck,
    label: 'Role-Based Access',
    floatClass: 'vetriea-float-3',
  },
] as const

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

export function AuthLayout({ children }: { children: React.ReactNode }) {
  const reduceMotion = useReducedMotion()

  return (
    <main className="vetriea-login-shell relative min-h-dvh w-full">
      {/* Desktop Left Campus Photo Layer (clipped on the right by the layered SVG S-curve) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-[44%] overflow-hidden min-[1180px]:block"
      >
        <img
          src={campusPhoto}
          alt=""
          fetchPriority="high"
          className="vetriea-banner-motion h-full w-full object-cover object-bottom"
        />
        {/* Soft cloud-sky highlight behind the top Vetriea logo so dark navy letters remain crisp */}
        <div
          className="absolute inset-x-0 top-0 h-[36%]"
          style={{
            background:
              'radial-gradient(ellipse 75% 75% at 43% 44%, rgba(255, 255, 255, 0.78) 0%, rgba(208, 237, 255, 0.45) 54%, rgba(75, 152, 219, 0.08) 100%)',
          }}
        />
        {/* Deep navy gradient overlay behind headline, description, and feature cards */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6, 43, 85, 0.04) 0%, rgba(6, 43, 85, 0.28) 22%, rgba(6, 43, 85, 0.80) 40%, rgba(7, 66, 108, 0.82) 60%, rgba(6, 43, 85, 0.34) 76%, rgba(6, 43, 85, 0.04) 90%)',
          }}
        />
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

      {/* Tablet / Mobile ambient campus & turquoise backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden min-[1180px]:hidden"
      >
        <img
          src={campusPhoto}
          alt=""
          className="vetriea-banner-motion h-full w-full object-cover object-center opacity-25"
        />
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
        {/* Left Branding Column (~34.5% on desktop) */}
        <section
          aria-label="Vetriea Eduverse"
          className="hidden shrink-0 flex-col justify-between px-[clamp(24px,2.3vw,42px)] py-[clamp(22px,3.2dvh,40px)] min-[1180px]:flex min-[1180px]:w-[34.2%]"
        >
          {/* Top Centered Vetriea Logo + EDUVERSE Pill */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.45, ease: 'easeOut' }}
            className="flex justify-center pt-[clamp(14px,3.6dvh,48px)] pr-[clamp(12px,2vw,36px)]"
          >
            <VetrieaBrandLogo size="lg" />
          </motion.div>

          {/* Center Value Proposition & 3 Feature Glass Cards */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.55, delay: 0.08, ease: 'easeOut' }}
            className="my-auto max-w-[490px] pr-[clamp(14px,2vw,34px)]"
          >
            <h1 className="text-[clamp(28px,2.48vw,42px)] font-bold leading-[1.14] tracking-[-0.02em] text-white drop-shadow-[0_2px_12px_rgba(4,24,52,0.42)]">
              Every Part of Your
              <br />
              Campus,{' '}
              <span className="text-[#35E8F2]">
                Moving
                <br />
                Together.
              </span>
            </h1>

            <p className="mt-[clamp(12px,1.7dvh,18px)] max-w-[445px] text-[clamp(13.5px,1.02vw,16.5px)] font-normal leading-[1.48] text-white/92 drop-shadow-[0_1px_6px_rgba(4,24,52,0.35)]">
              A complete {APP_NAME} platform to manage admissions, academics, HR, finance and more — in one
              connected platform.
            </p>

            <div className="mt-[clamp(16px,2.4dvh,26px)] grid grid-cols-3 gap-[clamp(8px,0.75vw,13px)]">
              {platformFeatures.map(({ icon: Icon, label, floatClass }) => (
                <div
                  key={label}
                  className={`vetriea-feature-glass ${floatClass} flex min-h-[clamp(84px,10.5dvh,106px)] flex-col items-center justify-center rounded-2xl px-2.5 py-3 text-center`}
                >
                  <Icon className="mb-2 h-[clamp(20px,2.4dvh,25px)] w-[clamp(20px,2.4dvh,25px)] text-[#45EFF7]" />
                  <span className="text-[clamp(11px,0.78vw,12.5px)] font-medium leading-[1.28] text-white/95">
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Bottom spacer so the campus building & green lawn remain prominently visible */}
          <div className="h-[clamp(96px,17dvh,185px)] shrink-0" aria-hidden="true" />
        </section>

        {/* Middle & Right Interactive Sections (~65.8% on desktop) */}
        <section className="flex min-w-0 flex-1 flex-col items-center justify-center px-4 py-6 sm:px-6 sm:py-8 min-[1180px]:flex-row min-[1180px]:items-center min-[1180px]:justify-start min-[1180px]:py-0 min-[1180px]:pl-[clamp(10px,1.3vw,26px)] min-[1180px]:pr-[clamp(14px,2vw,40px)]">
          {/* Mobile / Tablet Brand Header above Login Card */}
          <div className="mb-5 flex max-w-full flex-col items-center px-2 text-center min-[1180px]:hidden">
            <VetrieaBrandLogo size="md" />
            <p className="mt-2.5 max-w-md text-xs font-medium text-[#425D78] sm:text-sm">
              Every part of your campus, moving together in {APP_NAME}.
            </p>
          </div>

          {children}
        </section>
      </div>
    </main>
  )
}
