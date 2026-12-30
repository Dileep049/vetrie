import { forwardRef, useEffect, useMemo, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Check,
  Coins,
  Copy,
  Crown,
  Eye,
  EyeOff,
  GraduationCap,
  Headset,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Monitor,
  Rocket,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  UsersRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import toast from 'react-hot-toast'
import { AuthLayout, SchoolPortalBrandLogo } from '@/layouts/AuthLayout'
import { formatSchoolDisplayName } from '@/utils/formatSchoolName'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ApiError } from '@/lib/http'
import { authService } from '@/services/authService'
import type { SchoolDemoAccount, SchoolPortalInfo, UserRole } from '@/types/auth'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'
import { cn } from '@/utils/cn'
import { emailField } from '@/utils/formValidation'
import './LoginPage.css'

const PORTAL_SESSION_KEY = 'vetrie_school_portal_session'
const PORTAL_RETURN_SLUG_KEY = 'vetrie_portal_return_slug'

const staffLoginSchema = z.object({
  email: emailField(),
  password: z
    .string()
    .min(1, 'Password is required')
    .min(6, 'Password must be at least 6 characters'),
})

const studentPasswordSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Student Login ID, Admission Number, or Email is required')
    .max(255),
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

const forgotPasswordSchema = z.object({
  email: emailField(),
})

type StaffLoginForm = z.infer<typeof staffLoginSchema>
type StudentPasswordForm = z.infer<typeof studentPasswordSchema>
type StudentEmailForm = z.infer<typeof studentEmailSchema>
type StudentOtpForm = z.infer<typeof studentOtpSchema>
type ForgotPasswordForm = z.infer<typeof forgotPasswordSchema>

type LoginMode = 'staff' | 'student'
type StudentAuthMode = 'password' | 'otp-email' | 'otp-code'

interface SchoolRoleOption {
  role: Exclude<UserRole, 'super_admin'>
  label: string
  subtitle: string
  mode: LoginMode
  icon: LucideIcon
  color: string
  bg: string
}

const SCHOOL_ROLE_OPTIONS: SchoolRoleOption[] = [
  {
    role: 'admin',
    label: 'Admin',
    subtitle: 'School Administrator',
    mode: 'staff',
    icon: Settings,
    color: '#0EA5E9',
    bg: '#E6F5FE',
  },
  {
    role: 'principal',
    label: 'Principal',
    subtitle: 'Head of School',
    mode: 'staff',
    icon: Crown,
    color: '#10B981',
    bg: '#E4F9F2',
  },
  {
    role: 'hr',
    label: 'HR',
    subtitle: 'Human Resources',
    mode: 'staff',
    icon: Users,
    color: '#F59E0B',
    bg: '#FEF4E2',
  },
  {
    role: 'hod',
    label: 'HOD',
    subtitle: 'Department Head',
    mode: 'staff',
    icon: BookOpen,
    color: '#8B5CF6',
    bg: '#F2EEFE',
  },
  {
    role: 'crm',
    label: 'CRE',
    subtitle: 'Admissions & Relations',
    mode: 'staff',
    icon: Headset,
    color: '#EC4899',
    bg: '#FDEBF3',
  },
  {
    role: 'accounts',
    label: 'Accounts',
    subtitle: 'Fee & Finance Team',
    mode: 'staff',
    icon: Coins,
    color: '#22C55E',
    bg: '#E7F9ED',
  },
  {
    role: 'staff',
    label: 'Staff',
    subtitle: 'Campus Operations',
    mode: 'staff',
    icon: UserRound,
    color: '#3B82F6',
    bg: '#EAF2FE',
  },
  {
    role: 'teacher',
    label: 'Teacher',
    subtitle: 'Faculty & Academics',
    mode: 'staff',
    icon: GraduationCap,
    color: '#0284C7',
    bg: '#E6F4FD',
  },
  {
    role: 'parent',
    label: 'Parent',
    subtitle: 'Guardian Portal',
    mode: 'staff',
    icon: UsersRound,
    color: '#0D9488',
    bg: '#E5F7F5',
  },
  {
    role: 'student',
    label: 'Student',
    subtitle: 'Student Portal',
    mode: 'student',
    icon: GraduationCap,
    color: '#9333EA',
    bg: '#F3ECFE',
  },
]

interface LabeledInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  icon: ReactNode
  error?: string
  trailing?: ReactNode
}

const LabeledInput = forwardRef<HTMLInputElement, LabeledInputProps>(
  ({ label, icon, error, trailing, className, id, ...props }, ref) => {
    const inputId = id ?? label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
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

function readStoredPortal(slug?: string): { portalToken?: string; school?: SchoolPortalInfo } {
  if (typeof window === 'undefined' || !slug) return {}
  try {
    const raw = window.sessionStorage.getItem(PORTAL_SESSION_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as { portalToken?: string; school?: SchoolPortalInfo }
    if (
      parsed?.school &&
      (parsed.school.slug.toLowerCase() === slug.toLowerCase() ||
        parsed.school.id.toLowerCase() === slug.toLowerCase())
    ) {
      return parsed
    }
  } catch {
    // ignore invalid stored portal state
  }
  return {}
}

export default function SchoolPortalLoginPage() {
  const { schoolSlug = '' } = useParams<{ schoolSlug: string }>()
  const location = useLocation()
  const navState = (location.state ?? null) as {
    portalSchool?: SchoolPortalInfo
    portalToken?: string
  } | null
  const { login, loginStudent, requestStudentOtp, loginWithStudentOtp, isLoading } = useAuth()
  const reduceMotion = useReducedMotion()

  const stored = useMemo(() => readStoredPortal(schoolSlug), [schoolSlug])
  const initialSchool =
    navState?.portalSchool && navState.portalSchool.slug.toLowerCase() === schoolSlug.toLowerCase()
      ? navState.portalSchool
      : stored.school ?? null
  const portalToken = navState?.portalToken || stored.portalToken

  const [school, setSchool] = useState<SchoolPortalInfo | null>(initialSchool)
  const [portalLoading, setPortalLoading] = useState(!initialSchool)
  const [portalError, setPortalError] = useState<string | null>(null)
  const [demoModeEnabled, setDemoModeEnabled] = useState(false)
  const [demoAccounts, setDemoAccounts] = useState<SchoolDemoAccount[]>([])

  const [mode, setMode] = useState<LoginMode>('staff')
  const [selectedRole, setSelectedRole] = useState<SchoolRoleOption | null>(null)
  const [studentAuthMode, setStudentAuthMode] = useState<StudentAuthMode>('password')
  const [studentEmail, setStudentEmail] = useState('')
  const [otpSending, setOtpSending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotSending, setForgotSending] = useState(false)
  const [forgotResult, setForgotResult] = useState<{ message: string; devResetUrl?: string } | null>(null)
  const [linkCopied, setLinkCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function loadPortal() {
      if (!schoolSlug.trim()) {
        setPortalError('Invalid school login address.')
        setPortalLoading(false)
        return
      }
      if (!initialSchool) setPortalLoading(true)
      setPortalError(null)
      try {
        const res = await authService.getSchoolPortal(schoolSlug, portalToken)
        if (!cancelled) {
          setSchool(res.school)
          setDemoModeEnabled(Boolean(res.demoModeEnabled))
          setDemoAccounts(Array.isArray(res.demoAccounts) ? res.demoAccounts : [])
        }
      } catch (error) {
        if (!cancelled) {
          setPortalError(getAuthErrorMessage(error, 'This school login portal is unavailable or inactive.'))
        }
      } finally {
        if (!cancelled) setPortalLoading(false)
      }
    }
    void loadPortal()
    return () => {
      cancelled = true
    }
  }, [schoolSlug, portalToken, initialSchool])

  const displaySchoolName = formatSchoolDisplayName(school?.name) || school?.name || ''

  useEffect(() => {
    if (displaySchoolName) {
      document.title = `${displaySchoolName} — Sign In`
    }
  }, [displaySchoolName])

  const staffForm = useForm<StaffLoginForm>({
    resolver: zodResolver(staffLoginSchema),
    defaultValues: { email: '', password: '' },
  })

  const studentPwForm = useForm<StudentPasswordForm>({
    resolver: zodResolver(studentPasswordSchema),
    defaultValues: { identifier: '', password: '' },
  })

  const studentEmailForm = useForm<StudentEmailForm>({
    resolver: zodResolver(studentEmailSchema),
    defaultValues: { email: '' },
  })

  const studentOtpForm = useForm<StudentOtpForm>({
    resolver: zodResolver(studentOtpSchema),
    defaultValues: { email: '', code: '' },
  })

  const forgotForm = useForm<ForgotPasswordForm>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  const onStaffSubmit = async (data: StaffLoginForm) => {
    if (!school) return
    setAuthError(null)
    try {
      await login({
        email: data.email.trim().toLowerCase(),
        password: data.password,
        schoolId: school.id,
        schoolSlug: school.slug,
        ...(selectedRole ? { expectedRole: selectedRole.role } : {}),
      })
    } catch (error) {
      const message = getAuthErrorMessage(error, 'Invalid email or password for this school.')
      setAuthError(message)
      toast.error(message)
    }
  }

  const onStudentPasswordSubmit = async (data: StudentPasswordForm) => {
    if (!school) return
    setAuthError(null)
    try {
      await loginStudent({
        identifier: data.identifier.trim(),
        password: data.password,
        schoolId: school.id,
        schoolSlug: school.slug,
        ...(selectedRole?.role === 'student' ? { expectedRole: 'student' } : {}),
      })
    } catch (error) {
      const message = getAuthErrorMessage(error, 'Invalid student credentials for this school.')
      setAuthError(message)
      toast.error(message)
    }
  }

  const onStudentEmailSubmit = async (data: StudentEmailForm) => {
    setAuthError(null)
    setOtpSending(true)
    try {
      const result = await requestStudentOtp(data.email)
      setStudentEmail(data.email)
      studentOtpForm.setValue('email', data.email)
      setStudentAuthMode('otp-code')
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

  const onStudentOtpSubmit = async (data: StudentOtpForm) => {
    setAuthError(null)
    try {
      await loginWithStudentOtp(data)
    } catch (error) {
      const message = getAuthErrorMessage(error, 'Unable to verify your code. Please try again.')
      setAuthError(message)
      toast.error(message)
    }
  }

  const onForgotSubmit = forgotForm.handleSubmit(async (data) => {
    setForgotSending(true)
    setForgotResult(null)
    try {
      const res = await authService.forgotPassword({
        email: data.email.trim().toLowerCase(),
        ...(school?.code ? { schoolCode: school.code } : {}),
      })
      setForgotResult({ message: res.message, devResetUrl: res.devResetUrl })
      toast.success('Password reset instructions processed')
    } catch (error) {
      toast.error(getAuthErrorMessage(error, 'Unable to process password reset request.'))
    } finally {
      setForgotSending(false)
    }
  })

  const allowFrontendDemo = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true'
  const isDemoMode = Boolean(allowFrontendDemo && demoModeEnabled && demoAccounts.length > 0)
  const demoAccountByRole = useMemo(
    () => new Map(demoAccounts.map((acc) => [acc.role, acc])),
    [demoAccounts],
  )

  const selectRoleOption = (option: SchoolRoleOption) => {
    setSelectedRole(option)
    setAuthError(null)
    setStudentAuthMode('password')
    setMode(option.mode)
    staffForm.clearErrors()
    studentPwForm.clearErrors()

    const demoAcc = isDemoMode ? demoAccountByRole.get(option.role) : undefined
    if (demoAcc) {
      setShowPassword(false)
      if (demoAcc.mode === 'student') {
        studentPwForm.setValue('identifier', demoAcc.email, { shouldValidate: true })
        studentPwForm.setValue('password', demoAcc.password, { shouldValidate: true })
      } else {
        staffForm.setValue('email', demoAcc.email, { shouldValidate: true })
        staffForm.setValue('password', demoAcc.password, { shouldValidate: true })
      }
      return
    }

    window.setTimeout(() => {
      const el = document.getElementById(
        option.mode === 'student' ? 'school-student-identifier' : 'school-staff-email',
      )
      el?.focus()
    }, 30)
  }

  const switchMode = (next: LoginMode) => {
    setMode(next)
    setStudentAuthMode('password')
    setStudentEmail('')
    setAuthError(null)
    if (next === 'student') {
      if (selectedRole && selectedRole.mode !== 'student') {
        setSelectedRole(SCHOOL_ROLE_OPTIONS.find((r) => r.role === 'student') ?? null)
      }
    } else if (selectedRole?.role === 'student') {
      setSelectedRole(null)
    }
    staffForm.clearErrors()
    studentPwForm.clearErrors()
    studentEmailForm.clearErrors()
    studentOtpForm.clearErrors()
  }

  const copyPortalLink = async () => {
    if (!school) return
    const url = `${window.location.origin}/school/${encodeURIComponent(school.slug)}/login`
    try {
      await navigator.clipboard.writeText(url)
      setLinkCopied(true)
      toast.success('School login link copied')
      window.setTimeout(() => setLinkCopied(false), 2000)
    } catch {
      toast.error('Unable to copy link')
    }
  }

  if (portalLoading) {
    return (
      <AuthLayout>
        <div className="flex w-full justify-center">
          <div className="vetriea-login-card flex w-full max-w-[464px] flex-col items-center justify-center gap-3 px-8 py-14 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#008C9E]" />
            <p className="text-sm font-semibold text-[#071C3D]">Loading school login portal...</p>
          </div>
        </div>
      </AuthLayout>
    )
  }

  if (portalError || !school) {
    return (
      <AuthLayout>
        <div className="flex w-full justify-center">
          <div className="vetriea-login-card flex w-full max-w-[464px] flex-col items-center gap-4 px-8 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <Building2 className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-[#071C3D]">School Portal Unavailable</h2>
              <p className="mt-1.5 text-sm text-[#425D78]">
                {portalError || 'The requested school portal could not be found or is inactive.'}
              </p>
            </div>
            <Link
              to="/login"
              className="vetriea-signin-btn inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Main Login</span>
            </Link>
          </div>
        </div>
      </AuthLayout>
    )
  }

  const modeKey = mode === 'staff' ? 'staff' : `student-${studentAuthMode}`

  return (
    <AuthLayout schoolPortal={school}>
      <div className="flex min-w-0 w-full flex-col items-center gap-6 min-[1180px]:flex-row min-[1180px]:items-stretch min-[1180px]:gap-[clamp(14px,1.55vw,28px)]">
        {/* Middle Login Card */}
        <motion.section
          aria-labelledby="school-login-title"
          initial={reduceMotion ? false : { opacity: 1, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.35, ease: 'easeOut' }}
          className="vetriea-login-card flex w-full max-w-[464px] shrink-0 flex-col justify-between px-[clamp(22px,2vw,34px)] py-[clamp(22px,3dvh,32px)] min-[1180px]:min-h-[clamp(560px,76dvh,710px)] min-[1180px]:w-[clamp(355px,27.8vw,475px)]"
        >
          <div>
            {/* Dynamic School Logo & Welcome Header */}
            <div className="flex flex-col items-center text-center">
              <SchoolPortalBrandLogo school={school} size="md" variant="card" />
              <h2
                id="school-login-title"
                className="mt-[clamp(12px,2dvh,20px)] text-[clamp(22px,2.7dvh,28px)] font-bold tracking-[-0.02em] text-[#071C3D]"
              >
                Welcome Back
              </h2>
              <p className="mt-1 text-[clamp(12.5px,1.5dvh,14px)] font-medium text-[#425D78]">
                Sign in to your {displaySchoolName} account
              </p>
            </div>

            {/* Staff / Student Tabs */}
            <div
              className="mt-[clamp(14px,2dvh,20px)] rounded-[14px] border border-[#DCEAF3] bg-[#EAF2F7] p-1"
              role="group"
              aria-label="Choose account type"
            >
              <div className="relative grid grid-cols-2 gap-1">
                {(['staff', 'student'] as const).map((tab) => {
                  const active = mode === tab
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => switchMode(tab)}
                      aria-pressed={active}
                      className={cn(
                        'relative z-10 flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] text-[13.5px] font-semibold transition-colors duration-200',
                        active ? 'text-[#071C3D]' : 'text-[#4A6580] hover:text-[#071C3D]',
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="school-portal-auth-tab-pill"
                          transition={
                            reduceMotion
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 460, damping: 36 }
                          }
                          className="vetriea-tab-active-pill absolute inset-0 -z-10 rounded-[10px]"
                        />
                      )}
                      {tab === 'staff' ? (
                        <Users className="h-4 w-4 shrink-0" />
                      ) : (
                        <GraduationCap className="h-4 w-4 shrink-0" />
                      )}
                      <span className="capitalize">{tab}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {selectedRole && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#D4E8F5] bg-[#F2FAFE] px-3 py-1.5 text-xs">
                <span className="text-[#425D78]">
                  Role:{' '}
                  <strong className="font-bold text-[#071C3D]">{selectedRole.label}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedRole(null)}
                  className="cursor-pointer font-semibold text-[#007D91] hover:text-[#07547B] hover:underline"
                >
                  Clear
                </button>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-[14px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                <span>{authError}</span>
              </div>
            )}

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={modeKey}
                initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
                className="mt-[clamp(14px,2dvh,20px)]"
              >
                {mode === 'staff' && (
                  <form
                    onSubmit={staffForm.handleSubmit(onStaffSubmit)}
                    className="space-y-[clamp(12px,1.7dvh,18px)]"
                    noValidate
                  >
                    <LabeledInput
                      id="school-staff-email"
                      label="Email"
                      type="email"
                      autoComplete="email"
                      placeholder="name@yourschool.edu"
                      icon={<Mail className="h-[18px] w-[18px]" />}
                      error={staffForm.formState.errors.email?.message}
                      {...staffForm.register('email', {
                        onChange: () => {
                          if (authError) setAuthError(null)
                        },
                      })}
                    />

                    <div className="space-y-1.5">
                      <LabeledInput
                        id="school-staff-password"
                        label="Password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="••••••••"
                        icon={<Lock className="h-[18px] w-[18px]" />}
                        error={staffForm.formState.errors.password?.message}
                        trailing={
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#5C7691] transition hover:bg-[#EAF3F8] hover:text-[#071C3D]"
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
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setForgotResult(null)
                            forgotForm.reset({ email: staffForm.getValues('email') || '' })
                            setForgotOpen(true)
                          }}
                          className="cursor-pointer text-xs font-semibold text-[#007D91] hover:text-[#07547B] hover:underline"
                        >
                          Forgot Password?
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="vetriea-signin-btn group mt-1 flex h-[clamp(46px,5.5dvh,52px)] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-6 text-[15px] font-bold tracking-[0.01em] text-white disabled:cursor-not-allowed disabled:opacity-65"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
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

                {mode === 'student' && studentAuthMode === 'password' && (
                  <form
                    onSubmit={studentPwForm.handleSubmit(onStudentPasswordSubmit)}
                    className="space-y-[clamp(12px,1.7dvh,18px)]"
                    noValidate
                  >
                    <LabeledInput
                      id="school-student-identifier"
                      label="Student Login ID / Admission Number"
                      type="text"
                      autoComplete="username"
                      placeholder="Admission No, Student ID, or Email"
                      icon={<GraduationCap className="h-[18px] w-[18px]" />}
                      error={studentPwForm.formState.errors.identifier?.message}
                      {...studentPwForm.register('identifier', {
                        onChange: () => {
                          if (authError) setAuthError(null)
                        },
                      })}
                    />

                    <LabeledInput
                      id="school-student-password"
                      label="Password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      icon={<Lock className="h-[18px] w-[18px]" />}
                      error={studentPwForm.formState.errors.password?.message}
                      trailing={
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#5C7691] transition hover:bg-[#EAF3F8] hover:text-[#071C3D]"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      }
                      {...studentPwForm.register('password', {
                        onChange: () => {
                          if (authError) setAuthError(null)
                        },
                      })}
                    />

                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthError(null)
                          setStudentAuthMode('otp-email')
                        }}
                        className="cursor-pointer font-semibold text-[#007D91] hover:text-[#07547B] hover:underline"
                      >
                        Use Email Verification Code (OTP)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotResult(null)
                          forgotForm.reset({ email: '' })
                          setForgotOpen(true)
                        }}
                        className="cursor-pointer font-semibold text-[#007D91] hover:text-[#07547B] hover:underline"
                      >
                        Forgot Password?
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="vetriea-signin-btn group mt-1 flex h-[clamp(46px,5.5dvh,52px)] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-6 text-[15px] font-bold tracking-[0.01em] text-white disabled:cursor-not-allowed disabled:opacity-65"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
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

                {mode === 'student' && studentAuthMode === 'otp-email' && (
                  <form
                    onSubmit={studentEmailForm.handleSubmit(onStudentEmailSubmit)}
                    className="space-y-4"
                    noValidate
                  >
                    <LabeledInput
                      id="school-student-otp-email"
                      label="Registered Student Email"
                      type="email"
                      autoComplete="email"
                      placeholder="student@yourschool.edu"
                      icon={<Mail className="h-[18px] w-[18px]" />}
                      error={studentEmailForm.formState.errors.email?.message}
                      {...studentEmailForm.register('email')}
                    />
                    <button
                      type="submit"
                      disabled={otpSending}
                      className="vetriea-signin-btn group flex h-[clamp(46px,5.5dvh,52px)] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-6 text-[15px] font-bold text-white"
                    >
                      {otpSending ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Sending Code...</span>
                        </>
                      ) : (
                        <>
                          <span>Send Verification Code</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudentAuthMode('password')}
                      className="w-full cursor-pointer rounded-xl py-1.5 text-xs font-semibold text-[#07547B] hover:text-[#007D91]"
                    >
                      Sign in with Student ID &amp; Password instead
                    </button>
                  </form>
                )}

                {mode === 'student' && studentAuthMode === 'otp-code' && (
                  <form
                    onSubmit={studentOtpForm.handleSubmit(onStudentOtpSubmit)}
                    className="space-y-4"
                    noValidate
                  >
                    <div className="rounded-[14px] border border-[#CBE7F6] bg-[#EDF8FE] px-4 py-3 text-xs text-[#2B4866]">
                      A 6-digit verification code was sent to{' '}
                      <span className="font-semibold text-[#071C3D]">{studentEmail}</span>.
                    </div>
                    <LabeledInput
                      id="school-student-otp-code"
                      label="6-Digit Verification Code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="123456"
                      icon={<KeyRound className="h-[18px] w-[18px]" />}
                      error={studentOtpForm.formState.errors.code?.message}
                      {...studentOtpForm.register('code')}
                    />
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="vetriea-signin-btn group flex h-[clamp(46px,5.5dvh,52px)] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-6 text-[15px] font-bold text-white"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <>
                          <span>Verify &amp; Sign In</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStudentAuthMode('otp-email')
                        studentOtpForm.reset({ email: studentEmail, code: '' })
                      }}
                      className="w-full cursor-pointer rounded-xl py-1.5 text-xs font-semibold text-[#07547B] hover:text-[#007D91]"
                    >
                      Use a different email
                    </button>
                  </form>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Shareable Link + Security Footer */}
          <div className="mt-4 space-y-2.5 border-t border-[#E4EFF7] pt-3 text-center">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={copyPortalLink}
                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#007D91] hover:text-[#07547B] hover:underline"
              >
                {linkCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{linkCopied ? 'School link copied' : 'Copy school login link'}</span>
              </button>
              <Link
                to="/login"
                onClick={() => {
                  try {
                    window.sessionStorage.removeItem(PORTAL_SESSION_KEY)
                    window.localStorage.removeItem(PORTAL_RETURN_SLUG_KEY)
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1 font-semibold text-[#425D78] hover:text-[#071C3D]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Exit School</span>
              </Link>
            </div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5A7590]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#008E9C]" />
              <span>Authenticated workspace for {displaySchoolName}</span>
            </div>
          </div>
        </motion.section>

        {/* Right School Role Selection / Quick Demo Access Card */}
        <motion.aside
          aria-label={isDemoMode ? 'Quick Demo Access' : `${school.name} Roles`}
          initial={reduceMotion ? false : { opacity: 1, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.4, delay: 0.04, ease: 'easeOut' }}
          className="vetriea-demo-card flex w-full max-w-[540px] shrink-0 flex-col justify-between px-[clamp(16px,1.5vw,28px)] py-[clamp(18px,2.7dvh,28px)] min-[1180px]:min-h-[clamp(560px,76dvh,710px)] min-[1180px]:w-[clamp(428px,32.6vw,544px)]"
        >
          <div>
            <div className="mb-[clamp(14px,2dvh,20px)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#CBE7F6] bg-[#E3F4FC] text-[#07547B]">
                  {isDemoMode ? <Monitor className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
                </span>
                <div>
                  <h3 className="text-[clamp(15.5px,1.8dvh,18px)] font-bold tracking-[-0.015em] text-[#071C3D]">
                    {isDemoMode ? 'Quick Demo Access' : 'Quick Access'}
                  </h3>
                  <p className="text-[12px] font-medium text-[#425D78]">
                    {isDemoMode
                      ? 'Choose a role to try the system'
                      : `Choose a role to sign in to ${displaySchoolName}`}
                  </p>
                </div>
              </div>

              {isDemoMode ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#C3E9F2] bg-[#E7F8FB] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#07547B]">
                  <Rocket className="h-3.5 w-3.5 text-[#007D91]" />
                  DEMO
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#C3E9F2] bg-[#E7F8FB] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#07547B]">
                  {school.code}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-[clamp(8px,1.1dvh,12px)] sm:grid-cols-2">
              {SCHOOL_ROLE_OPTIONS.map((option) => {
                const Icon = option.icon
                const selected = selectedRole?.role === option.role
                const demoAcc = isDemoMode ? demoAccountByRole.get(option.role) : undefined

                return (
                  <button
                    key={option.role}
                    type="button"
                    onClick={() => selectRoleOption(option)}
                    aria-label={demoAcc ? `Use ${option.label} demo account` : `Select ${option.label} login`}
                    aria-pressed={selected}
                    className={cn(
                      'vetriea-role-tile flex h-[clamp(56px,7dvh,72px)] min-w-0 w-full cursor-pointer items-center gap-2.5 px-2.5 text-left xl:gap-3 xl:px-3',
                      selected && 'vetriea-role-tile-selected',
                    )}
                  >
                    <span
                      className="flex h-[clamp(32px,4dvh,40px)] w-[clamp(32px,4dvh,40px)] shrink-0 items-center justify-center rounded-[11px]"
                      style={{
                        backgroundColor: option.bg,
                        color: option.color,
                      }}
                    >
                      <Icon className="h-[17px] w-[17px] xl:h-[18px] xl:w-[18px]" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[clamp(12px,1.4dvh,14px)] font-bold leading-snug text-[#071C3D]">
                        {option.label}
                      </span>
                      <span className="block truncate text-[clamp(10px,1.15dvh,11.5px)] font-medium leading-snug text-[#425D78]">
                        {demoAcc ? demoAcc.email : option.subtitle}
                      </span>
                    </span>

                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                  </button>
                )
              })}
            </div>
          </div>

          <p className="mt-4 border-t border-[#E4EFF7] pt-3 text-center text-[11.5px] font-medium text-[#5A7590]">
            {isDemoMode
              ? 'Select any role card above to pre-fill demo sign-in credentials'
              : `Use your individual ${displaySchoolName} account credentials to sign in`}
          </p>
        </motion.aside>
      </div>

      {/* Forgot Password Dialog */}
      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader module="admin">
            <DialogTitle className="text-white">Reset Password</DialogTitle>
            <DialogDescription className="text-white/85">
              Enter your registered email address for {school.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onForgotSubmit} className="space-y-4 px-6 py-5">
            {forgotResult && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-1.5">
                <p className="font-semibold">{forgotResult.message}</p>
                {forgotResult.devResetUrl && (
                  <p className="font-mono break-all">
                    Dev Reset Link:{' '}
                    <a href={forgotResult.devResetUrl} className="underline text-[#007D91]">
                      {forgotResult.devResetUrl}
                    </a>
                  </p>
                )}
              </div>
            )}
            <LabeledInput
              id="school-forgot-email"
              label="Registered Email"
              type="email"
              placeholder="user@yourschool.edu"
              icon={<Mail className="h-4 w-4" />}
              error={forgotForm.formState.errors.email?.message}
              {...forgotForm.register('email')}
            />
            <DialogFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>
                Close
              </Button>
              <Button type="submit" isLoading={forgotSending}>
                Send Reset Link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AuthLayout>
  )
}
