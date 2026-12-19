import type { ModalModule } from './modalModuleUtils'

/** Multi-layered 3D-styled SVG illustrations tailored per module for modal headers. */
export function ModalIllustration({ module }: { module: ModalModule }) {
  return (
    <div className="relative flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-gradient-to-br from-white/22 via-white/12 to-[#00C9D2]/25 p-1.5 shadow-[0_10px_24px_-6px_rgba(0,0,0,0.35),inset_0_1px_1px_rgba(255,255,255,0.45)] backdrop-blur-md">
      <svg viewBox="0 0 64 64" className="h-10 w-10 drop-shadow-[0_4px_8px_rgba(6,29,53,0.45)]" aria-hidden="true">
        <defs>
          <linearGradient id={`mi-teal-${module}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7CF5FA" />
            <stop offset="100%" stopColor="#00A8B5" />
          </linearGradient>
          <linearGradient id={`mi-gold-${module}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
          <linearGradient id={`mi-paper-${module}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#DDF2FA" />
          </linearGradient>
        </defs>

        {module === 'student' && (
          <>
            <path d="M8 24L32 13l24 11-24 11L8 24z" fill={`url(#mi-teal-${module})`} stroke="#061D35" strokeWidth="1.6" />
            <path d="M18 29v12c0 5 6.3 9 14 9s14-4 14-9V29l-14 6.5L18 29z" fill="#082B4C" stroke="#7CF5FA" strokeWidth="1.4" />
            <path d="M51 26v13" stroke={`url(#mi-gold-${module})`} strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="51" cy="41" r="3" fill={`url(#mi-gold-${module})`} />
            <circle cx="32" cy="13" r="2.5" fill="#FFFFFF" />
          </>
        )}

        {module === 'class' && (
          <>
            <rect x="8" y="14" width="48" height="32" rx="6" fill="#0B3B5E" stroke="#7CF5FA" strokeWidth="2" />
            <rect x="13" y="19" width="38" height="22" rx="3" fill="#082B4C" />
            <path d="M19 26h20M19 32h14" stroke="#7CF5FA" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="16" y="46" width="32" height="5" rx="2.5" fill={`url(#mi-gold-${module})`} />
            <circle cx="46" cy="29" r="6" fill={`url(#mi-teal-${module})`} />
            <path d="M43.5 29l1.8 1.8 3.2-3.5" stroke="#061D35" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          </>
        )}

        {module === 'subject' && (
          <>
            <rect x="12" y="34" width="38" height="12" rx="3.5" fill={`url(#mi-teal-${module})`} stroke="#061D35" strokeWidth="1.5" />
            <rect x="14" y="23" width="36" height="12" rx="3.5" fill={`url(#mi-paper-${module})`} stroke="#082B4C" strokeWidth="1.5" />
            <rect x="11" y="12" width="38" height="12" rx="3.5" fill={`url(#mi-gold-${module})`} stroke="#061D35" strokeWidth="1.5" />
            <path d="M41 12v14l3-2.5 3 2.5V12z" fill="#EF4444" />
            <path d="M18 18h16M20 29h18M19 40h20" stroke="#082B4C" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
          </>
        )}

        {(module === 'exam' || module === 'attendance') && (
          <>
            <rect x="13" y="10" width="36" height="44" rx="6" fill={`url(#mi-paper-${module})`} stroke="#082B4C" strokeWidth="1.8" />
            <rect x="23" y="6" width="16" height="8" rx="3" fill={`url(#mi-teal-${module})`} stroke="#061D35" strokeWidth="1.4" />
            <path d="M20 24l3 3 6-6M20 35l3 3 6-6" stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M33 25h10M33 36h10M20 45h18" stroke="#6483A0" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M46 31l7 7-13 13-8 2 2-8z" fill={`url(#mi-gold-${module})`} stroke="#061D35" strokeWidth="1.4" />
          </>
        )}

        {module === 'result' && (
          <>
            <rect x="12" y="10" width="36" height="44" rx="6" fill={`url(#mi-paper-${module})`} stroke="#082B4C" strokeWidth="1.8" />
            <text x="22" y="30" fill="#008C95" fontSize="14" fontWeight="800" fontFamily="sans-serif">A+</text>
            <path d="M19 38h20M19 44h14" stroke="#6483A0" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="47" cy="41" r="10" fill={`url(#mi-gold-${module})`} stroke="#061D35" strokeWidth="1.5" />
            <path d="M43 41l3 3 5-6" stroke="#061D35" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        )}

        {(module === 'staff' || module === 'hr' || module === 'parent') && (
          <>
            <rect x="10" y="14" width="44" height="38" rx="7" fill={`url(#mi-paper-${module})`} stroke="#082B4C" strokeWidth="1.8" />
            <rect x="10" y="14" width="44" height="11" rx="7" fill={`url(#mi-teal-${module})`} />
            <circle cx="24" cy="36" r="6" fill="#082B4C" />
            <path d="M16 48c1.5-4.5 14.5-4.5 16 0" fill="#082B4C" />
            <path d="M35 33h13M35 39h10M35 45h12" stroke="#52677D" strokeWidth="2.3" strokeLinecap="round" />
          </>
        )}

        {module === 'finance' && (
          <>
            <rect x="10" y="18" width="40" height="30" rx="6" fill={`url(#mi-teal-${module})`} stroke="#061D35" strokeWidth="1.8" />
            <rect x="34" y="27" width="19" height="12" rx="4" fill={`url(#mi-paper-${module})`} stroke="#061D35" strokeWidth="1.5" />
            <circle cx="40" cy="33" r="2.2" fill="#082B4C" />
            <circle cx="24" cy="18" r="8" fill={`url(#mi-gold-${module})`} stroke="#061D35" strokeWidth="1.5" />
            <text x="20.5" y="21.5" fill="#061D35" fontSize="10" fontWeight="800">₹</text>
          </>
        )}

        {(module === 'timetable' || module === 'calendar') && (
          <>
            <rect x="11" y="14" width="42" height="38" rx="7" fill={`url(#mi-paper-${module})`} stroke="#082B4C" strokeWidth="1.8" />
            <rect x="11" y="14" width="42" height="12" rx="7" fill={`url(#mi-teal-${module})`} />
            <path d="M21 10v7M43 10v7" stroke={`url(#mi-gold-${module})`} strokeWidth="3" strokeLinecap="round" />
            <rect x="18" y="31" width="8" height="7" rx="2" fill="#008C95" />
            <rect x="29" y="31" width="8" height="7" rx="2" fill="#CFE3F2" />
            <rect x="40" y="31" width="7" height="7" rx="2" fill="#F59E0B" />
            <rect x="18" y="41" width="8" height="6" rx="2" fill="#CFE3F2" />
            <rect x="29" y="41" width="18" height="6" rx="2" fill="#7CF5FA" />
          </>
        )}

        {(module === 'school' || module === 'admission') && (
          <>
            <path d="M10 26L32 12l22 14v24H10V26z" fill={`url(#mi-paper-${module})`} stroke="#082B4C" strokeWidth="1.8" />
            <path d="M7 27L32 11l25 16" fill="none" stroke={`url(#mi-teal-${module})`} strokeWidth="3.5" strokeLinecap="round" />
            <rect x="26" y="35" width="12" height="15" rx="2" fill="#082B4C" />
            <rect x="16" y="29" width="7" height="7" rx="1.5" fill={`url(#mi-teal-${module})`} />
            <rect x="41" y="29" width="7" height="7" rx="1.5" fill={`url(#mi-teal-${module})`} />
            <circle cx="32" cy="21" r="3" fill={`url(#mi-gold-${module})`} />
          </>
        )}

        {module === 'inventory' && (
          <>
            <path d="M32 10L52 20v24L32 54 12 44V20l20-10z" fill={`url(#mi-gold-${module})`} stroke="#061D35" strokeWidth="1.8" />
            <path d="M12 20l20 10 20-10M32 30v24" stroke="#061D35" strokeWidth="1.8" fill="none" />
            <path d="M22 15l20 10" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
          </>
        )}

        {module === 'support' && (
          <>
            <rect x="10" y="14" width="44" height="32" rx="9" fill={`url(#mi-paper-${module})`} stroke="#082B4C" strokeWidth="1.8" />
            <path d="M22 46l-6 8v-8" fill="#DDF2FA" stroke="#082B4C" strokeWidth="1.8" />
            <circle cx="23" cy="30" r="3" fill="#008C95" />
            <circle cx="32" cy="30" r="3" fill="#008C95" />
            <circle cx="41" cy="30" r="3" fill="#008C95" />
          </>
        )}

        {module === 'warning' && (
          <>
            <path d="M32 10L55 50H9L32 10z" fill={`url(#mi-gold-${module})`} stroke="#061D35" strokeWidth="2" strokeLinejoin="round" />
            <path d="M32 24v12" stroke="#061D35" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="32" cy="43" r="2.2" fill="#061D35" />
          </>
        )}

        {(module === 'admin' || module === 'confirm') && (
          <>
            <path d="M32 10l18 7v14c0 11.5-7.6 20.4-18 23.5C21.6 51.4 14 42.5 14 31V17l18-7z" fill={`url(#mi-teal-${module})`} stroke="#061D35" strokeWidth="1.8" />
            <path d="M24 31l5.5 5.5 11-11.5" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        )}
      </svg>
    </div>
  )
}
