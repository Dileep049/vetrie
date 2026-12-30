import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { VetrieaBrandLogo } from '@/layouts/AuthLayout'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ApiError } from '@/lib/http'
import './LoginPage.css'

const changeTempPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Temporary password is required'),
    newPassword: z
      .string()
      .min(10, 'New password must be at least 10 characters')
      .max(128, 'Password must not exceed 128 characters')
      .regex(/[a-z]/, 'Include at least one lowercase letter')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/\d/, 'Include at least one number')
      .regex(/[^A-Za-z0-9]/, 'Include at least one special character'),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'New passwords do not match',
    path: ['confirmPassword'],
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: 'New password must be different from your temporary password',
    path: ['newPassword'],
  })

type ChangeTempPasswordForm = z.infer<typeof changeTempPasswordSchema>

export default function FirstLoginChangePasswordPage() {
  const { user, changePassword, logout } = useAuth()
  const navigate = useNavigate()
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const form = useForm<ChangeTempPasswordForm>({
    resolver: zodResolver(changeTempPasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const onSubmit = form.handleSubmit(async (data) => {
    setSubmitError(null)
    setSubmitting(true)
    try {
      const res = await changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
        confirmPassword: data.confirmPassword,
      })
      toast.success('Password updated! Continuing to your school workspace...')
      const updatedUser = res?.user ?? user
      const isSetupOwner = updatedUser?.role === 'admin' || updatedUser?.role === 'principal'
      if (updatedUser?.role === 'student') {
        navigate('/my-profile', { replace: true })
      } else if (isSetupOwner && updatedUser?.isSetupCompleted === false) {
        navigate('/setup', { replace: true })
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to update your password. Verify your temporary password and try again.'
      setSubmitError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  })

  return (
    <div className="flex w-full justify-center">
      <div className="vetriea-login-card w-full max-w-[490px] px-7 py-7">
        <div className="flex flex-col items-center text-center">
          <VetrieaBrandLogo size="md" />
          <h2 className="mt-4 text-2xl font-bold tracking-[-0.02em] text-[#071C3D]">
            Update Temporary Password
          </h2>
          <p className="mt-1 text-sm font-medium text-[#425D78]">
            For your security, please set a new password before continuing
          </p>
        </div>

        <div className="mt-5 rounded-2xl border border-[#D4E8F5] bg-[#F3FAFE] p-3.5 text-xs text-[#284461] space-y-1">
          {user?.schoolName && (
            <div className="flex items-center gap-2 font-semibold text-[#082B4C]">
              <Building2 className="h-3.5 w-3.5 text-[#008C95] shrink-0" />
              <span>{user.schoolName}</span>
            </div>
          )}
          <div className="text-[11.5px] text-[#52677D]">
            Signed in as <span className="font-semibold text-[#082B4C]">{user?.email}</span>
          </div>
        </div>

        {submitError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
            <span>{submitError}</span>
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="temp-current-pw" className="block text-[13px] font-semibold text-[#071C3D]">
              Temporary Password
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#647D98]">
                <KeyRound className="h-[18px] w-[18px]" />
              </span>
              <input
                id="temp-current-pw"
                type={showCurrent ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your temporary password"
                className="vetriea-input h-11 w-full pl-11 pr-11 text-[14px]"
                {...form.register('currentPassword')}
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#5C7691] hover:bg-[#EAF3F8]"
                aria-label={showCurrent ? 'Hide temporary password' : 'Show temporary password'}
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {form.formState.errors.currentPassword && (
              <p className="text-xs font-medium text-rose-600">
                {form.formState.errors.currentPassword.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="temp-new-pw" className="block text-[13px] font-semibold text-[#071C3D]">
              New Password
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#647D98]">
                <Lock className="h-[18px] w-[18px]" />
              </span>
              <input
                id="temp-new-pw"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Min 10 chars, upper, lower, digit, symbol"
                className="vetriea-input h-11 w-full pl-11 pr-11 text-[14px]"
                {...form.register('newPassword')}
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#5C7691] hover:bg-[#EAF3F8]"
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {form.formState.errors.newPassword && (
              <p className="text-xs font-medium text-rose-600">
                {form.formState.errors.newPassword.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="temp-confirm-pw" className="block text-[13px] font-semibold text-[#071C3D]">
              Confirm New Password
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#647D98]">
                <Lock className="h-[18px] w-[18px]" />
              </span>
              <input
                id="temp-confirm-pw"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                className="vetriea-input h-11 w-full pl-11 pr-11 text-[14px]"
                {...form.register('confirmPassword')}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#5C7691] hover:bg-[#EAF3F8]"
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {form.formState.errors.confirmPassword && (
              <p className="text-xs font-medium text-rose-600">
                {form.formState.errors.confirmPassword.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="vetriea-signin-btn flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-6 text-[15px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-65"
          >
            <span>{submitting ? 'Updating Password...' : 'Save Password & Continue'}</span>
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => void logout()}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 py-1 text-xs font-semibold text-[#425D78] hover:text-[#082B4C]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </form>

        <div className="mt-5 border-t border-[#E4EFF7] pt-3 text-center">
          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#5A7590]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#008E9C]" />
            <span>Protected by enterprise role-based security</span>
          </div>
        </div>
      </div>
    </div>
  )
}
