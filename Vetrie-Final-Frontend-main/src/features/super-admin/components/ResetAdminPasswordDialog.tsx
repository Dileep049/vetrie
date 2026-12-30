import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react'
import type { ResetAdminPasswordPayload } from '../types'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Button,
  Input,
} from '@/components/ui'

const resetSchema = z
  .object({
    temporaryPassword: z
      .string()
      .min(10, 'Temporary password must be at least 10 characters')
      .max(128, 'Password must not exceed 128 characters')
      .regex(/[a-z]/, 'Include at least one lowercase letter')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/\d/, 'Include at least one number')
      .regex(/[^A-Za-z0-9]/, 'Include at least one special character'),
    confirmPassword: z.string().min(1, 'Confirm password is required'),
  })
  .refine((d) => d.temporaryPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

type ResetForm = z.infer<typeof resetSchema>

interface ResetAdminPasswordDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  schoolName?: string
  adminEmail?: string
  isLoading?: boolean
  onConfirm: (payload: ResetAdminPasswordPayload) => void
}

export function ResetAdminPasswordDialog({
  open,
  onOpenChange,
  schoolName,
  adminEmail,
  isLoading,
  onConfirm,
}: ResetAdminPasswordDialogProps) {
  const [showTemp, setShowTemp] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const form = useForm<ResetForm>({
    resolver: zodResolver(resetSchema),
    defaultValues: { temporaryPassword: '', confirmPassword: '' },
  })

  useEffect(() => {
    if (open) {
      form.reset({ temporaryPassword: '', confirmPassword: '' })
      setShowTemp(false)
      setShowConfirm(false)
    }
  }, [open, form])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader module="admin">
          <DialogTitle>Reset School Admin Password</DialogTitle>
          <DialogDescription>
            Set a new temporary password for {schoolName || 'this school'}. Existing sessions will be
            signed out and the admin will be required to change it on next login.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit((data) =>
            onConfirm({
              temporaryPassword: data.temporaryPassword,
              confirmPassword: data.confirmPassword,
            }),
          )}
          className="space-y-4 px-6 py-5"
        >
          {adminEmail && (
            <div className="rounded-xl border border-[#D5E6F2] bg-[#F7FBFE] px-3.5 py-2.5 text-xs text-[#284461]">
              Admin Account: <span className="font-semibold text-[#082B4C]">{adminEmail}</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
              <KeyRound className="h-3.5 w-3.5 text-[#008C95]" />
              Temporary Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Input
                type={showTemp ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Min 10 chars, upper, lower, digit, symbol"
                className="pr-10 rounded-xl"
                error={form.formState.errors.temporaryPassword?.message}
                {...form.register('temporaryPassword')}
              />
              <button
                type="button"
                onClick={() => setShowTemp((v) => !v)}
                className="absolute right-2.5 top-2.5 rounded-lg p-1 text-[#5C7691] hover:bg-[#EAF3F8]"
                aria-label={showTemp ? 'Hide temporary password' : 'Show temporary password'}
              >
                {showTemp ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
              <Lock className="h-3.5 w-3.5 text-[#008C95]" />
              Confirm Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Input
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter temporary password"
                className="pr-10 rounded-xl"
                error={form.formState.errors.confirmPassword?.message}
                {...form.register('confirmPassword')}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-2.5 top-2.5 rounded-lg p-1 text-[#5C7691] hover:bg-[#EAF3F8]"
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <DialogFooter className="px-0 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isLoading}>
              Reset Password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
