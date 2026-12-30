import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Hash,
  KeyRound,
  Lock,
  Mail,
  School,
  ShieldCheck,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { APP_NAME } from '@/constants/app'
import { VetrieaBrandLogo } from '@/layouts/AuthLayout'
import { authService } from '@/services/authService'
import { ApiError } from '@/lib/http'
import type { PasswordSetupVerification } from '@/types/auth'
import './LoginPage.css'

const passwordSchema = z
  .object({
    newPassword: z
      .string()
      .min(10, 'Password must be at least 10 characters')
      .max(128, 'Password must not exceed 128 characters')
      .regex(/[a-z]/, 'Include at least one lowercase letter')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/\d/, 'Include at least one number')
      .regex(/[^A-Za-z0-9]/, 'Include at least one special character'),
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

type PasswordForm = z.infer<typeof passwordSchema>

export default function SetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() || ''

  const [verifying, setVerifying] = useState(true)
  const [verifyError, setVerifyError] = useState<string | null>(null)
  const [details, setDetails] = useState<PasswordSetupVerification | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [completed, setCompleted] = useState<{
    email: string
    schoolCode: string
    schoolName: string
  } | null>(null)

  const form = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  })

  useEffect(() => {
    let active = true
    if (!token) {
      setVerifyError('Missing password setup token. Please open the link from your email.')
      setVerifying(false)
      return
    }
    setVerifying(true)
    setVerifyError(null)
    void authService
      .verifyPasswordSetupToken(token)
      .then((res) => {
        if (active) setDetails(res)
      })
      .catch((err) => {
        if (!active) return
        setVerifyError(
          err instanceof ApiError
            ? err.message
            : 'This password link is invalid or has expired.',
        )
      })
      .finally(() => {
        if (active) setVerifying(false)
      })
    return () => {
      active = false
    }
  }, [token])

  const onSubmit = form.handleSubmit(async (data) => {
    setSubmitError(null)
    setSubmitting(true)
    try {
      const res = await authService.completePasswordSetup({
        token,
        newPassword: data.newPassword,
        confirmPassword: data.confirmPassword,
      })
      setCompleted(res)
      toast.success('Password set successfully. Please sign in to continue.')
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to save your password. Please request a fresh link.'
      setSubmitError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  })

  return (
    <div className="flex w-full justify-center">
      <section className="vetriea-login-card w-full max-w-[490px] px-6 py-7 sm:px-8 sm:py-8">
        <div className="flex flex-col items-center text-center">
          <VetrieaBrandLogo size="md" />
          <h2 className="mt-5 text-2xl font-bold tracking-[-0.02em] text-[#071C3D]">
            {completed
              ? 'Password Ready'
              : details?.mode === 'reset'
                ? 'Reset Your Password'
                : 'Create Your Password'}
          </h2>
          <p className="mt-1 text-sm text-[#425D78]">
            {completed
              ? `Sign in to ${APP_NAME} using your school code and new password.`
              : 'Set a strong password to activate your school administrator access.'}
          </p>
        </div>

        {verifying && (
          <div className="my-8 flex flex-col items-center gap-3 text-sm text-[#425D78]">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#CBE5F3] border-t-[#008C95]" />
            <span>Verifying your secure link...</span>
          </div>
        )}

        {!verifying && verifyError && (
          <div className="mt-6 space-y-5">
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Link Unavailable</p>
                <p className="mt-1 text-xs leading-relaxed">{verifyError}</p>
              </div>
            </div>
            <Link
              to="/login"
              className="vetriea-signin-btn flex h-11 w-full items-center justify-center gap-2 rounded-[14px] text-sm font-bold text-white"
            >
              Return to Common Login
            </Link>
          </div>
        )}

        {!verifying && !verifyError && completed && (
          <div className="mt-6 space-y-5">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2 text-emerald-950">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <span>Your password has been saved</span>
              </div>
              <div className="space-y-1 text-xs text-emerald-900">
                <p>
                  Email: <span className="font-semibold">{completed.email}</span>
                </p>
                {completed.schoolCode && (
                  <p>
                    School Code:{' '}
                    <span className="font-mono font-bold">{completed.schoolCode}</span>
                  </p>
                )}
              </div>
            </div>

            <Link
              to={`/login?email=${encodeURIComponent(completed.email)}${
                completed.schoolCode ? `&schoolCode=${encodeURIComponent(completed.schoolCode)}` : ''
              }`}
              className="vetriea-signin-btn group flex h-12 w-full items-center justify-center gap-2 rounded-[14px] text-sm font-bold text-white"
            >
              <span>Sign In Now</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        )}

        {!verifying && !verifyError && !completed && details && (
          <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
            {/* Verified school account summary */}
            <div className="rounded-2xl border border-[#CBE4F2] bg-[#F2FAFE] p-3.5 space-y-1.5 text-xs text-[#284461]">
              {details.organizationName && (
                <div className="flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 text-[#008C95] shrink-0" />
                  <span>
                    Organization: <strong className="text-[#071C3D]">{details.organizationName}</strong>
                  </span>
                </div>
              )}
              {details.schoolName && (
                <div className="flex items-center gap-2">
                  <School className="h-3.5 w-3.5 text-[#008C95] shrink-0" />
                  <span>
                    School: <strong className="text-[#071C3D]">{details.schoolName}</strong>
                  </span>
                </div>
              )}
              {details.schoolCode && (
                <div className="flex items-center gap-2">
                  <Hash className="h-3.5 w-3.5 text-[#008C95] shrink-0" />
                  <span>
                    School Code:{' '}
                    <span className="rounded bg-white px-2 py-0.5 font-mono font-bold text-[#082B4C] border border-[#CFE4F1]">
                      {details.schoolCode}
                    </span>
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-[#008C95] shrink-0" />
                <span>
                  Account: <strong className="text-[#071C3D]">{details.email}</strong>
                </span>
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[14px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                <AlertCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="new-password" className="block text-[13px] font-semibold text-[#071C3D]">
                New Password
              </label>
              <div className="group relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#647D98] group-focus-within:text-[#008C9E]">
                  <Lock className="h-[18px] w-[18px]" />
                </span>
                <input
                  id="new-password"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="At least 10 characters with upper, lower, number & symbol"
                  className="vetriea-input h-12 w-full pl-11 pr-11 text-[14px]"
                  {...form.register('newPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowNew((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-[#5C7691] hover:bg-[#EAF3F8]"
                  aria-label={showNew ? 'Hide password' : 'Show password'}
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {form.formState.errors.newPassword?.message && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {form.formState.errors.newPassword.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-password" className="block text-[13px] font-semibold text-[#071C3D]">
                Confirm Password
              </label>
              <div className="group relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#647D98] group-focus-within:text-[#008C9E]">
                  <KeyRound className="h-[18px] w-[18px]" />
                </span>
                <input
                  id="confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  className="vetriea-input h-12 w-full pl-11 pr-11 text-[14px]"
                  {...form.register('confirmPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-[#5C7691] hover:bg-[#EAF3F8]"
                  aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {form.formState.errors.confirmPassword?.message && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {form.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="vetriea-signin-btn group mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] text-[15px] font-bold text-white disabled:opacity-65"
            >
              {submitting ? 'Saving Password...' : 'Save Password & Continue'}
              {!submitting && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />}
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-[#E4EFF7] pt-4 text-center">
          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#5A7590]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#008E9C]" />
            <span>Single-use encrypted password setup</span>
          </div>
        </div>
      </section>
    </div>
  )
}
