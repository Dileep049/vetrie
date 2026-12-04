import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff, Mail, Lock, KeyRound } from 'lucide-react'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { DUMMY_ACCOUNTS } from '@/constants/users'
import { Button, Input, Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui'
import { cn } from '@/utils/cn'
import { emailField, requiredText } from '@/utils/formValidation'

const loginSchema = z.object({
  email: emailField(),
  password: requiredText('Password', 6),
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

export default function LoginPage() {
  const { login, requestStudentOtp, loginWithStudentOtp, isLoading } = useAuth()
  const [mode, setMode] = useState<LoginMode>('staff')
  const [studentStep, setStudentStep] = useState<StudentStep>('email')
  const [studentEmail, setStudentEmail] = useState('')
  const [otpSending, setOtpSending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [selectedDemo, setSelectedDemo] = useState<string | null>(null)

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
    await login(data)
  }

  const onStudentEmailSubmit = async (data: StudentEmailFormData) => {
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
      const message = error instanceof Error ? error.message : 'Failed to send code'
      toast.error(message)
    } finally {
      setOtpSending(false)
    }
  }

  const onStudentOtpSubmit = async (data: StudentOtpFormData) => {
    await loginWithStudentOtp(data)
  }

  const fillDemo = (email: string, password: string) => {
    setMode('staff')
    staffForm.setValue('email', email)
    staffForm.setValue('password', password)
    setSelectedDemo(email)
  }

  const switchMode = (next: LoginMode) => {
    setMode(next)
    setStudentStep('email')
    setStudentEmail('')
  }

  return (
    <Card className="border-0 shadow-xl">
      <CardHeader className="text-center pb-2">
        <div className="lg:hidden flex justify-center mb-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-primary)]">
            <span className="text-xl font-bold text-[var(--color-primary-foreground)]">V</span>
          </div>
        </div>
        <CardTitle className="text-2xl">Welcome back</CardTitle>
        <CardDescription>Sign in to your VETRIE account</CardDescription>
      </CardHeader>

      <CardContent>
        <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-[var(--color-muted)]/30 p-1">
          <button
            type="button"
            onClick={() => switchMode('staff')}
            className={cn(
              'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              mode === 'staff'
                ? 'bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm'
                : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]',
            )}
          >
            Staff
          </button>
          <button
            type="button"
            onClick={() => switchMode('student')}
            className={cn(
              'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              mode === 'student'
                ? 'bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm'
                : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]',
            )}
          >
            Student
          </button>
        </div>

        {mode === 'staff' && (
          <form onSubmit={staffForm.handleSubmit(onStaffSubmit)} className="space-y-4">
            <Input
              label="Email"
              type="email"
              placeholder="you@school.edu"
              leftIcon={<Mail className="h-4 w-4" />}
              error={staffForm.formState.errors.email?.message}
              {...staffForm.register('email')}
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              leftIcon={<Lock className="h-4 w-4" />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="cursor-pointer hover:text-[var(--color-foreground)] transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
              error={staffForm.formState.errors.password?.message}
              {...staffForm.register('password')}
            />

            <Button type="submit" className="w-full" size="lg" isLoading={isLoading}>
              Sign In
            </Button>
          </form>
        )}

        {mode === 'student' && studentStep === 'email' && (
          <form onSubmit={studentEmailForm.handleSubmit(onStudentEmailSubmit)} className="space-y-4">
            <p className="text-sm text-[var(--color-muted)]">
              Enter the email address registered with your school. We will send a one-time code to sign in.
            </p>
            <Input
              label="Student email"
              type="email"
              placeholder="student@school.edu"
              leftIcon={<Mail className="h-4 w-4" />}
              error={studentEmailForm.formState.errors.email?.message}
              {...studentEmailForm.register('email')}
            />
            <Button type="submit" className="w-full" size="lg" isLoading={otpSending}>
              Send OTP
            </Button>
          </form>
        )}

        {mode === 'student' && studentStep === 'otp' && (
          <form onSubmit={studentOtpForm.handleSubmit(onStudentOtpSubmit)} className="space-y-4">
            <p className="text-sm text-[var(--color-muted)]">
              Enter the 6-digit code sent to <span className="font-medium text-[var(--color-foreground)]">{studentEmail}</span>.
            </p>
            <input type="hidden" {...studentOtpForm.register('email')} />
            <Input
              label="Verification code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              maxLength={6}
              leftIcon={<KeyRound className="h-4 w-4" />}
              error={studentOtpForm.formState.errors.code?.message}
              {...studentOtpForm.register('code')}
            />
            <Button type="submit" className="w-full" size="lg" isLoading={isLoading}>
              Verify &amp; sign in
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setStudentStep('email')
                studentOtpForm.reset({ email: studentEmail, code: '' })
              }}
            >
              Use a different email
            </Button>
          </form>
        )}

        {mode === 'staff' && (
          <div className="mt-8">
            <p className="text-xs font-medium text-[var(--color-muted)] uppercase tracking-wider mb-3">
              Quick Demo Login
            </p>
            <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
              {DUMMY_ACCOUNTS.map((account) => (
                <motion.button
                  key={account.email}
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => fillDemo(account.email, account.password)}
                  className={cn(
                    'rounded-xl border px-3 py-2 text-left text-xs transition-all',
                    selectedDemo === account.email
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                      : 'border-[var(--color-border)] hover:border-[var(--color-primary)]/50',
                  )}
                >
                  <span className="font-medium capitalize block">
                    {account.role.replace('_', ' ')}
                  </span>
                  <span className="text-[var(--color-muted)] truncate block">{account.email}</span>
                </motion.button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
