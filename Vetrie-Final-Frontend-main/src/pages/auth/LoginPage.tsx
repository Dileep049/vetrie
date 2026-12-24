import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  Coins,
  Crown,
  Eye,
  EyeOff,
  GraduationCap,
  Headset,
  KeyRound,
  Lock,
  Mail,
  Monitor,
  Rocket,
  Settings,
  Shield,
  ShieldCheck,
  UserRound,
  Users,
  UsersRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import toast from 'react-hot-toast'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { APP_NAME } from '@/constants/app'
import { DUMMY_ACCOUNTS } from '@/constants/users'
import { ROLE_LABELS } from '@/constants/roles'
import { ApiError } from '@/lib/http'
import type { UserRole } from '@/types/auth'
import { VetrieaBrandLogo } from '@/layouts/AuthLayout'
import { cn } from '@/utils/cn'
import { emailField } from '@/utils/formValidation'
import './LoginPage.css'

const loginSchema = z.object({
  email: emailField(),
  password: z
    .string()
    .min(1, 'Password is required')
    .min(6, 'Password must be at least 6 characters'),
})

const studentEmailSchema = z.object({
  email: emailField(),
})

const studentOtpSchema = z.object({
  email: emailField(),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
})

type LoginFormData = z.infer<typeof loginSchema>
type StudentEmailFormData = z.infer<typeof studentEmailSchema>
type StudentOtpFormData = z.infer<typeof studentOtpSchema>

type LoginMode = 'staff' | 'student'
type StudentStep = 'email' | 'otp'

interface RoleBadgeStyle {
  icon: LucideIcon
  color: string
  bg: string
}

const ROLE_CARD_STYLES: Partial<Record<UserRole, RoleBadgeStyle>> = {
  super_admin: { icon: Shield, color: '#7C3AED', bg: '#F2ECFE' },
  admin: { icon: Settings, color: '#0EA5E9', bg: '#E6F5FE' },
  hr: { icon: Users, color: '#F59E0B', bg: '#FEF4E2' },
  principal: { icon: Crown, color: '#10B981', bg: '#E4F9F2' },
  hod: { icon: BookOpen, color: '#8B5CF6', bg: '#F2EEFE' },
  crm: { icon: Headset, color: '#EC4899', bg: '#FDEBF3' },
  accounts: { icon: Coins, color: '#22C55E', bg: '#E7F9ED' },
  staff: { icon: UserRound, color: '#3B82F6', bg: '#EAF2FE' },
  teacher: { icon: GraduationCap, color: '#0284C7', bg: '#E6F4FD' },
  parent: { icon: UsersRound, color: '#0D9488', bg: '#E5F7F5' },
  student: { icon: GraduationCap, color: '#9333EA', bg: '#F3ECFE' },
  accountant: { icon: Coins, color: '#22C55E', bg: '#E7F9ED' },
  counsellor: { icon: Headset, color: '#0EA5E9', bg: '#E6F5FE' },
  inventory: { icon: Settings, color: '#F97316', bg: '#FFF1E6' },
}

interface LabeledInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  icon: ReactNode
  error?: string
  trailing?: ReactNode
}

const LabeledInput = forwardRef<HTMLInputElement, LabeledInputProps>(
  ({ label, icon, error, trailing, className, id, ...props }, ref) => {
    const inputId = id ?? label.toLowerCase().replace(/\s+/g, '-')
    const errorId = `${inputId}-error`

    return (
      <div className="space-y-1.5">
        <label
          htmlFor={inputId}
          className="block text-[13px] font-semibold tracking-[-0.01em] text-[#071C3D]"
        >
          {label}
        </label>
        <div className="group relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-[#647D98] transition-colors duration-200 group-focus-within:text-[#008C9E]">
            {icon}
          </span>
          <input
            {...props}
            id={inputId}
            ref={ref}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              'vetriea-input h-[clamp(44px,5.2dvh,50px)] w-full pl-11 text-[14px] placeholder:text-[#7B92AA]',
              trailing ? 'pr-11' : 'pr-4',
              error && 'vetriea-input-error',
              className,
            )}
          />
          {trailing && (
            <span className="absolute right-2 top-1/2 z-10 -translate-y-1/2">{trailing}</span>
          )}
        </div>
        {error && (
          <p
            id={errorId}
            role="alert"
            className="flex items-center gap-1.5 pl-0.5 text-xs font-medium text-rose-600"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        )}
      </div>
    )
  },
)
LabeledInput.displayName = 'LabeledInput'

function getAuthErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.message?.trim()) return error.message
    if (error.statusCode === 401) return fallback
    if (error.statusCode === undefined) {
      return 'Unable to connect to the server. Check your connection and try again.'
    }
    return fallback
  }
  if (error instanceof Error && /network|timeout|fetch/i.test(error.message)) {
    return 'Unable to connect to the server. Check your connection and try again.'
  }
  return error instanceof Error ? error.message : fallback
}

export default function LoginPage() {
  const { login, requestStudentOtp, loginWithStudentOtp, isLoading } = useAuth()
  const reduceMotion = useReducedMotion()
  const [mode, setMode] = useState<LoginMode>('staff')
  const [studentStep, setStudentStep] = useState<StudentStep>('email')
  const [studentEmail, setStudentEmail] = useState('')
  const [otpSending, setOtpSending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [selectedDemo, setSelectedDemo] = useState<string | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)

  const showDemoAccounts = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true'

  const staffForm = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const studentEmailForm = useForm<StudentEmailFormData>({
    resolver: zodResolver(studentEmailSchema),
    defaultValues: { email: '' },
  })

  const studentOtpForm = useForm<StudentOtpFormData>({
    resolver: zodResolver(studentOtpSchema),
    defaultValues: { email: '', code: '' },
  })

  const onStaffSubmit = async (data: LoginFormData) => {
    setAuthError(null)
    try {
      await login(data)
    } catch (error) {
      const message = getAuthErrorMessage(error, 'Invalid email or password. Please try again.')
      setAuthError(message)
      toast.error(message)
    }
  }

  const onStudentEmailSubmit = async (data: StudentEmailFormData) => {
    setAuthError(null)
    setOtpSending(true)
    try {
      const result = await requestStudentOtp(data.email)
      setStudentEmail(data.email)
      studentOtpForm.setValue('email', data.email)
      setStudentStep('otp')
      toast.success(result.message || 'Verification code sent to your email')
      if (result.devOtp) {
        toast(`Dev OTP: ${result.devOtp}`, { icon: '🔑' })
        studentOtpForm.setValue('code', result.devOtp)
      }
    } catch (error) {
      const message = getAuthErrorMessage(error, 'Failed to send verification code.')
      setAuthError(message)
      toast.error(message)
    } finally {
      setOtpSending(false)
    }
  }

  const onStudentOtpSubmit = async (data: StudentOtpFormData) => {
    setAuthError(null)
    try {
      await loginWithStudentOtp(data)
    } catch (error) {
      const message = getAuthErrorMessage(error, 'Unable to verify your code. Please try again.')
      setAuthError(message)
      toast.error(message)
    }
  }

  const fillDemo = (email: string, password: string) => {
    setAuthError(null)
    setMode('staff')
    setStudentStep('email')
    staffForm.setValue('email', email, { shouldValidate: false })
    staffForm.setValue('password', password, { shouldValidate: false })
    staffForm.clearErrors()
    setSelectedDemo(email)
  }

  const switchMode = (next: LoginMode) => {
    setMode(next)
    setStudentStep('email')
    setStudentEmail('')
    setAuthError(null)
    staffForm.clearErrors()
    studentEmailForm.clearErrors()
    studentOtpForm.clearErrors()
  }

  const modeKey = mode === 'staff' ? 'staff' : `student-${studentStep}`

  return (
    <div
      className={cn(
        'flex min-w-0 w-full flex-col items-center gap-6 min-[1180px]:flex-row min-[1180px]:items-center min-[1180px]:gap-[clamp(14px,1.55vw,28px)]',
        !showDemoAccounts && 'min-[1180px]:justify-center',
      )}
    >
      {/* Middle Login Card (~458px at 1648px desktop baseline) */}
      <motion.section
        aria-labelledby="login-title"
        initial={reduceMotion ? false : { opacity: 1, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.35, ease: 'easeOut' }}
        className="vetriea-login-card flex w-full max-w-[464px] shrink-0 flex-col justify-between px-[clamp(22px,2vw,34px)] py-[clamp(22px,3.2dvh,34px)] min-[1180px]:min-h-[clamp(560px,76dvh,740px)] min-[1180px]:w-[clamp(355px,27.8vw,475px)]"
      >
        <div>
          {/* Original Vetriea Logo + EDUVERSE Capsule */}
          <div className="flex flex-col items-center text-center">
            <VetrieaBrandLogo size="md" />
            <h2
              id="login-title"
              className="mt-[clamp(16px,2.5dvh,26px)] text-[clamp(23px,2.8dvh,29px)] font-bold tracking-[-0.02em] text-[#071C3D]"
            >
              Welcome Back
            </h2>
            <p className="mt-1 text-[clamp(12.5px,1.5dvh,14px)] font-medium text-[#425D78]">
              Sign in to your {APP_NAME} account
            </p>
          </div>

          {/* Staff / Student Sliding Tabs */}
          <div
            className="mt-[clamp(16px,2.3dvh,24px)] rounded-[14px] border border-[#DCEAF3] bg-[#EAF2F7] p-1"
            role="group"
            aria-label="Choose account type"
          >
            <div className="relative grid grid-cols-2">
              {(['staff', 'student'] as const).map((tab) => {
                const isActive = mode === tab
                return (
                  <button
                    key={tab}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => switchMode(tab)}
                    className={cn(
                      'relative z-10 flex h-[clamp(38px,4.4dvh,42px)] cursor-pointer items-center justify-center gap-2 rounded-[11px] text-[13.5px] font-semibold transition-colors duration-200',
                      isActive ? 'text-white' : 'text-[#284461] hover:text-[#071C3D]',
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="vetriea-login-mode-pill"
                        className="vetriea-tab-active absolute inset-0 -z-10 rounded-[11px]"
                        transition={
                          reduceMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 420, damping: 34 }
                        }
                      />
                    )}
                    {tab === 'staff' ? (
                      <UsersRound className="h-4 w-4" />
                    ) : (
                      <GraduationCap className="h-4 w-4" />
                    )}
                    <span>{tab === 'staff' ? 'Staff' : 'Student'}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Auth Error Banner */}
          <AnimatePresence>
            {authError && (
              <motion.div
                role="alert"
                initial={reduceMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                className="mt-4 flex items-start gap-2 rounded-[14px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                <span>{authError}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Form Area */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={modeKey}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
              className="mt-[clamp(16px,2.3dvh,24px)]"
            >
              {mode === 'staff' && (
                <form
                  onSubmit={staffForm.handleSubmit(onStaffSubmit)}
                  noValidate
                  className="space-y-[clamp(14px,2dvh,20px)]"
                >
                  <LabeledInput
                    label="Email"
                    type="email"
                    autoComplete="username"
                    placeholder="Enter your email"
                    icon={<Mail className="h-[18px] w-[18px]" />}
                    error={staffForm.formState.errors.email?.message}
                    {...staffForm.register('email', {
                      onChange: () => {
                        if (authError) setAuthError(null)
                      },
                    })}
                  />

                  <LabeledInput
                    label="Password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    icon={<Lock className="h-[18px] w-[18px]" />}
                    error={staffForm.formState.errors.password?.message}
                    trailing={
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#5C7691] transition hover:bg-[#EAF3F8] hover:text-[#071C3D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C9CC]"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    }
                    {...staffForm.register('password', {
                      onChange: () => {
                        if (authError) setAuthError(null)
                      },
                    })}
                  />

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="vetriea-signin-btn group mt-2 flex h-[clamp(46px,5.5dvh,52px)] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-6 text-[15px] font-bold tracking-[0.01em] text-white disabled:cursor-not-allowed disabled:opacity-65"
                  >
                    {isLoading ? (
                      <>
                        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                          />
                        </svg>
                        <span>Signing In...</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In</span>
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {mode === 'student' && studentStep === 'email' && (
                <form
                  onSubmit={studentEmailForm.handleSubmit(onStudentEmailSubmit)}
                  noValidate
                  className="space-y-[clamp(14px,2dvh,20px)]"
                >
                  <p className="rounded-[14px] border border-[#D5E5F1] bg-[#F2FAFE] px-3.5 py-3 text-xs leading-relaxed text-[#425D78]">
                    Enter your registered school email address and we’ll send a 6-digit verification
                    code.
                  </p>
                  <LabeledInput
                    label="Student Email"
                    type="email"
                    autoComplete="email"
                    placeholder="Enter your student email"
                    icon={<Mail className="h-[18px] w-[18px]" />}
                    error={studentEmailForm.formState.errors.email?.message}
                    {...studentEmailForm.register('email', {
                      onChange: () => {
                        if (authError) setAuthError(null)
                      },
                    })}
                  />
                  <button
                    type="submit"
                    disabled={otpSending}
                    className="vetriea-signin-btn group flex h-[clamp(46px,5.5dvh,52px)] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-6 text-[15px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-65"
                  >
                    {otpSending ? (
                      <>
                        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                          />
                        </svg>
                        <span>Sending Code...</span>
                      </>
                    ) : (
                      <>
                        <span>Send Verification Code</span>
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {mode === 'student' && studentStep === 'otp' && (
                <form
                  onSubmit={studentOtpForm.handleSubmit(onStudentOtpSubmit)}
                  noValidate
                  className="space-y-[clamp(14px,2dvh,18px)]"
                >
                  <p className="rounded-[14px] border border-[#D5E5F1] bg-[#F2FAFE] px-3.5 py-2.5 text-xs leading-relaxed text-[#425D78]">
                    Enter the 6-digit verification code sent to{' '}
                    <span className="font-semibold text-[#071C3D]">{studentEmail}</span>.
                  </p>
                  <input type="hidden" {...studentOtpForm.register('email')} />
                  <LabeledInput
                    label="Verification Code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="Enter 6-digit code"
                    icon={<KeyRound className="h-[18px] w-[18px]" />}
                    error={studentOtpForm.formState.errors.code?.message}
                    {...studentOtpForm.register('code', {
                      onChange: () => {
                        if (authError) setAuthError(null)
                      },
                    })}
                  />
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="vetriea-signin-btn group flex h-[clamp(46px,5.5dvh,52px)] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-6 text-[15px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-65"
                  >
                    {isLoading ? (
                      <>
                        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                          />
                        </svg>
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <span>Verify &amp; Sign In</span>
                        <Check className="h-4 w-4" />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null)
                      setStudentStep('email')
                      studentOtpForm.reset({ email: studentEmail, code: '' })
                    }}
                    className="w-full cursor-pointer rounded-xl py-1.5 text-xs font-semibold text-[#07547B] transition hover:text-[#007D91]"
                  >
                    Use a different email
                  </button>
                </form>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Clean Enterprise Security Footer (no non-working controls) */}
        <div className="mt-6 border-t border-[#E4EFF7] pt-4 text-center">
          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#5A7590]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#008E9C]" />
            <span>Protected by enterprise role-based security</span>
          </div>
        </div>
      </motion.section>

      {/* Right Quick Demo Access Section (~524px at 1648px desktop baseline) */}
      {showDemoAccounts && (
        <motion.aside
          aria-label="Quick Demo Access"
          initial={reduceMotion ? false : { opacity: 1, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.4, delay: 0.04, ease: 'easeOut' }}
          className="vetriea-demo-card w-full max-w-[540px] shrink-0 px-[clamp(16px,1.5vw,28px)] py-[clamp(18px,2.7dvh,26px)] min-[1180px]:w-[clamp(428px,32.6vw,544px)]"
        >
          {/* Header Row */}
          <div className="mb-[clamp(14px,2dvh,20px)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#CBE7F6] bg-[#E3F4FC] text-[#07547B]">
                <Monitor className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-[clamp(15.5px,1.8dvh,18px)] font-bold tracking-[-0.015em] text-[#071C3D]">
                  Quick Demo Access
                </h3>
                <p className="text-[12px] font-medium text-[#425D78]">
                  Choose a role to try the system
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#C3E9F2] bg-[#E7F8FB] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#07547B]">
              <Rocket className="h-3.5 w-3.5 text-[#007D91]" />
              DEMO
            </span>
          </div>

          {/* 11 Roles in a Clean Two-Column Grid */}
          <div className="grid grid-cols-1 gap-[clamp(8px,1.1dvh,12px)] sm:grid-cols-2">
            {DUMMY_ACCOUNTS.map((account) => {
              const style = ROLE_CARD_STYLES[account.role] ?? {
                icon: UserRound,
                color: '#07547B',
                bg: '#E5F5FC',
              }
              const Icon = style.icon
              const selected = selectedDemo === account.email

              return (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => fillDemo(account.email, account.password)}
                  aria-label={`Use ${ROLE_LABELS[account.role]} demo account`}
                  aria-pressed={selected}
                  className={cn(
                    'vetriea-role-tile flex h-[clamp(56px,7dvh,72px)] min-w-0 w-full cursor-pointer items-center gap-2.5 px-2.5 text-left xl:gap-3 xl:px-3',
                    selected && 'vetriea-role-tile-selected',
                  )}
                >
                  <span
                    className="flex h-[clamp(32px,4dvh,40px)] w-[clamp(32px,4dvh,40px)] shrink-0 items-center justify-center rounded-[11px]"
                    style={{
                      backgroundColor: style.bg,
                      color: style.color,
                    }}
                  >
                    <Icon className="h-[17px] w-[17px] xl:h-[18px] xl:w-[18px]" />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[clamp(12px,1.4dvh,14px)] font-bold leading-snug text-[#071C3D]">
                      {ROLE_LABELS[account.role]}
                    </span>
                    <span className="block truncate text-[clamp(10px,1.15dvh,11.5px)] font-medium leading-snug text-[#425D78]">
                      {account.email}
                    </span>
                  </span>

                  {selected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#008E9C]" />
                  )}
                </button>
              )
            })}
          </div>
        </motion.aside>
      )}
    </div>
  )
}
