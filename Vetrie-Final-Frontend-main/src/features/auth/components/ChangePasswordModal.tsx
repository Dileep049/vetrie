import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ApiError } from '@/lib/http'
import { APP_NAME } from '@/constants/app'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui'
import { cn } from '@/utils/cn'

const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: z
      .string()
      .min(10, 'New password must be at least 10 characters')
      .max(128, 'Password must not exceed 128 characters')
      .regex(/[a-z]/, 'Include at least one lowercase letter')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/\d/, 'Include at least one number')
      .regex(/[^A-Za-z0-9]/, 'Include at least one special character'),
    confirmPassword: z.string().min(1, 'Please confirm your new password').max(128),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must differ from current password',
    path: ['newPassword'],
  })

type FormData = z.infer<typeof changePasswordFormSchema>

interface ChangePasswordModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

interface StrengthMeta {
  score: 0 | 1 | 2 | 3 | 4
  label: string
  barColor: string
  textColor: string
}

function evaluateStrength(password: string): StrengthMeta {
  if (!password) {
    return { score: 0, label: 'Enter a password', barColor: '#CBD5E1', textColor: '#647D98' }
  }
  let points = 0
  if (password.length >= 10) points += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1
  if (/\d/.test(password)) points += 1
  if (/[^A-Za-z0-9]/.test(password)) points += 1
  if (password.length >= 14 && points >= 3) points += 1

  if (points <= 1) {
    return { score: 1, label: 'Weak', barColor: '#EF4444', textColor: '#DC2626' }
  }
  if (points === 2) {
    return { score: 2, label: 'Fair', barColor: '#F59E0B', textColor: '#D97706' }
  }
  if (points <= 4) {
    return { score: 3, label: 'Good', barColor: '#0EA5E9', textColor: '#0284C7' }
  }
  return { score: 4, label: 'Strong', barColor: '#10B981', textColor: '#059669' }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Unable to update password. Please try again.'
}

export function ChangePasswordModal({ open, onOpenChange }: ChangePasswordModalProps) {
  const { changePassword } = useAuth()
  const reduceMotion = useReducedMotion()
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [succeeded, setSucceeded] = useState(false)

  const form = useForm<FormData>({
    resolver: zodResolver(changePasswordFormSchema),
    mode: 'onChange',
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  })

  const currentPassword = form.watch('currentPassword')
  const newPassword = form.watch('newPassword')
  const confirmPassword = form.watch('confirmPassword')

  useEffect(() => {
    if (!open) {
      const timer = window.setTimeout(() => {
        form.reset()
        setShowCurrent(false)
        setShowNew(false)
        setShowConfirm(false)
        setServerError(null)
        setSucceeded(false)
        setSubmitting(false)
      }, 200)
      return () => window.clearTimeout(timer)
    }
  }, [open, form])

  useEffect(() => {
    if (!succeeded) return
    const timer = window.setTimeout(() => {
      onOpenChange(false)
    }, 1700)
    return () => window.clearTimeout(timer)
  }, [succeeded, onOpenChange])

  const strength = useMemo(() => evaluateStrength(newPassword), [newPassword])

  const checks = useMemo(
    () => [
      { label: 'At least 10 characters', met: newPassword.length >= 10 },
      {
        label: 'Uppercase & lowercase letters',
        met: /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword),
      },
      { label: 'At least one number (0–9)', met: /\d/.test(newPassword) },
      { label: 'At least one special character', met: /[^A-Za-z0-9]/.test(newPassword) },
      {
        label: 'Different from current password',
        met: Boolean(newPassword) && newPassword !== currentPassword,
      },
      {
        label: 'Passwords match',
        met: Boolean(confirmPassword) && newPassword === confirmPassword,
      },
    ],
    [currentPassword, newPassword, confirmPassword],
  )

  const onSubmit = async (data: FormData) => {
    setServerError(null)
    setSubmitting(true)
    try {
      await changePassword(data)
      setSucceeded(true)
      toast.success('Password updated successfully')
    } catch (error) {
      setServerError(getErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent
        hideCloseButton
        preventOutsideClose={submitting}
        className="w-[calc(100%-1.5rem)] max-w-[470px] gap-0 overflow-hidden rounded-3xl border border-[var(--color-border)] bg-[var(--color-card)] p-0 shadow-[0_28px_72px_-16px_rgba(6,43,85,0.34)]"
      >
        {/* Navy-to-Teal Gradient Header with Animated Security Shield */}
        <div className="relative overflow-hidden bg-[image:var(--color-brand-gradient-r)] px-6 py-5 text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[var(--color-accent-bright)]/20 blur-2xl"
          />
          <button
            type="button"
            onClick={() => !submitting && onOpenChange(false)}
            disabled={submitting}
            aria-label="Close change password modal"
            className="absolute right-4 top-4 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-white/12 text-white/85 transition hover:bg-white/22 hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="relative z-10 flex items-center gap-4 pr-8">
            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
              {!reduceMotion && (
                <motion.span
                  aria-hidden="true"
                  animate={{ scale: [1, 1.24, 1], opacity: [0.45, 0.12, 0.45] }}
                  transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute inset-0 rounded-2xl bg-[var(--color-accent-bright)]/40"
                />
              )}
              <motion.div
                initial={reduceMotion ? false : { scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-white/25 bg-white/15 shadow-lg backdrop-blur-md"
              >
                <ShieldCheck className="h-6 w-6 text-[var(--color-accent-bright)]" />
              </motion.div>
            </div>

            <div>
              <DialogTitle className="text-lg font-bold tracking-tight text-white">
                Change Password
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-white/80">
                Keep your {APP_NAME} account protected
              </DialogDescription>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          <AnimatePresence mode="wait">
            {succeeded ? (
              <motion.div
                key="success"
                initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
                className="flex flex-col items-center py-8 text-center"
              >
                <motion.div
                  initial={reduceMotion ? false : { scale: 0.5 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 20 }}
                  className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-[#00A8B5] text-white shadow-[0_12px_28px_-8px_rgba(16,185,129,0.5)]"
                >
                  <Check className="h-8 w-8 stroke-[2.5]" />
                </motion.div>
                <h3 className="text-lg font-bold text-[var(--color-foreground)]">Password Updated!</h3>
                <p className="mt-1.5 max-w-xs text-sm text-[var(--color-muted-foreground)]">
                  Your password has been securely updated and active sessions refreshed.
                </p>
                <Button type="button" onClick={() => onOpenChange(false)} className="mt-6 px-8">
                  Done
                </Button>
              </motion.div>
            ) : (
              <motion.form
                key="form"
                initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: reduceMotion ? 0 : 0.2 }}
                onSubmit={form.handleSubmit(onSubmit)}
                noValidate
                className="space-y-4"
              >
                {serverError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                    <span>{serverError}</span>
                  </div>
                )}

                {/* Current Password */}
                <PasswordField
                  id="change-current-password"
                  label="Current Password"
                  autoComplete="current-password"
                  placeholder="Enter current password"
                  visible={showCurrent}
                  onToggleVisible={() => setShowCurrent((v) => !v)}
                  icon={<Lock className="h-4 w-4" />}
                  error={form.formState.errors.currentPassword?.message}
                  {...form.register('currentPassword', {
                    onChange: () => serverError && setServerError(null),
                  })}
                />

                {/* New Password */}
                <div className="space-y-2.5">
                  <PasswordField
                    id="change-new-password"
                    label="New Password"
                    autoComplete="new-password"
                    placeholder="Enter strong new password"
                    visible={showNew}
                    onToggleVisible={() => setShowNew((v) => !v)}
                    icon={<KeyRound className="h-4 w-4" />}
                    error={form.formState.errors.newPassword?.message}
                    {...form.register('newPassword', {
                      onChange: () => serverError && setServerError(null),
                    })}
                  />

                  {/* Real-time Password Strength Indicator */}
                  <div className="space-y-1.5 rounded-2xl border border-[#E2EFF8] bg-[#F7FBFE] px-3.5 py-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#425D78]">Password Strength</span>
                      <span className="font-bold" style={{ color: strength.textColor }}>
                        {strength.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((segment) => {
                        const active = strength.score >= segment
                        return (
                          <div
                            key={segment}
                            className="h-1.5 overflow-hidden rounded-full bg-[#DCEAF4]"
                          >
                            <motion.div
                              initial={false}
                              animate={{ width: active ? '100%' : '0%' }}
                              transition={{ duration: reduceMotion ? 0 : 0.25, ease: 'easeOut' }}
                              className="h-full rounded-full"
                              style={{ backgroundColor: strength.barColor }}
                            />
                          </div>
                        )
                      })}
                    </div>

                    {/* Live Validation Checklist */}
                    <div className="grid grid-cols-1 gap-1.5 pt-2 sm:grid-cols-2">
                      {checks.map((check) => (
                        <div
                          key={check.label}
                          className={cn(
                            'flex items-center gap-1.5 text-[11.5px] transition-colors duration-200',
                            check.met ? 'font-medium text-[#07547B]' : 'text-[#6E88A2]',
                          )}
                        >
                          <CheckCircle2
                            className={cn(
                              'h-3.5 w-3.5 shrink-0 transition-all duration-200',
                              check.met ? 'scale-105 text-emerald-500' : 'text-[#B5CBE0]',
                            )}
                          />
                          <span className="truncate">{check.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Confirm Password */}
                <PasswordField
                  id="change-confirm-password"
                  label="Confirm Password"
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                  visible={showConfirm}
                  onToggleVisible={() => setShowConfirm((v) => !v)}
                  icon={<ShieldCheck className="h-4 w-4" />}
                  error={form.formState.errors.confirmPassword?.message}
                  {...form.register('confirmPassword', {
                    onChange: () => serverError && setServerError(null),
                  })}
                />

                {/* Footer Actions */}
                <div className="flex flex-col-reverse gap-2.5 border-t border-[#E6F1F8] pt-4 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => onOpenChange(false)}
                    className="sm:min-w-[100px]"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    isLoading={submitting}
                    disabled={submitting}
                    className="sm:min-w-[164px]"
                  >
                    Update Password
                  </Button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface PasswordFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  visible: boolean
  onToggleVisible: () => void
  icon: React.ReactNode
  error?: string
}

function PasswordField({
  id,
  label,
  visible,
  onToggleVisible,
  icon,
  error,
  className,
  ...props
}: PasswordFieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold uppercase tracking-wide text-[var(--color-foreground)]">
        {label}
      </label>
      <div className="group relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted-foreground)] transition-colors group-focus-within:text-[var(--color-primary)]">
          {icon}
        </span>
        <input
          {...props}
          id={id}
          type={visible ? 'text' : 'password'}
          aria-invalid={Boolean(error)}
          className={cn(
            'flex h-10.5 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] pl-10 pr-10 text-sm text-[var(--color-foreground)] shadow-2xs transition-all duration-200',
            'placeholder:text-[var(--color-muted-foreground)] hover:border-[var(--color-primary-border)]',
            'focus:border-[var(--color-primary)] focus:outline-none focus:ring-4 focus:ring-[var(--color-primary-soft)]',
            error && 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15',
            className,
          )}
        />
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="absolute right-2 top-1/2 flex h-7.5 w-7.5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[var(--color-muted-foreground)] transition hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-foreground)]"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-rose-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
