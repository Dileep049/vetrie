import { z } from 'zod'

export const strongPasswordSchema = z
  .string()
  .min(10, 'New password must be at least 10 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[a-z]/, 'Include at least one lowercase letter')
  .regex(/[A-Z]/, 'Include at least one uppercase letter')
  .regex(/\d/, 'Include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Include at least one special character')

export const schoolAccessSchema = z.object({
  email: z.string().trim().email('Valid school email is required').max(255),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
})

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(255),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  schoolCode: z.string().trim().max(32).optional(),
  schoolId: z.string().trim().max(80).optional(),
  schoolSlug: z.string().trim().max(120).optional(),
  expectedRole: z.string().trim().max(40).optional(),
})

export const studentLoginSchema = z.object({
  schoolCode: z.string().trim().max(32).optional(),
  schoolId: z.string().trim().max(80).optional(),
  schoolSlug: z.string().trim().max(120).optional(),
  expectedRole: z.string().trim().max(40).optional(),
  identifier: z.string().trim().min(1, 'Student Login ID, Admission Number, or Email is required').max(255),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
})

export const setupPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Valid setup token is required').max(256),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm password is required').max(128),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(255),
  schoolCode: z.string().trim().max(32).optional(),
})

export const verifySchoolCodeSchema = z.object({
  schoolCode: z.string().trim().min(2, 'School Code is required').max(32),
})

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm password is required').max(128),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from your current password',
    path: ['newPassword'],
  })

export const refreshSchema = z.object({
  refreshToken: z.string().optional(),
})

export const studentRequestOtpSchema = z.object({
  email: z.string().email().max(255),
})

export const studentVerifyOtpSchema = z.object({
  email: z.string().email().max(255),
  code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits'),
})

export const profileUpdateSchema = z
  .object({
    firstName: z.string().trim().min(1, 'First name is required').max(80).optional(),
    lastName: z.string().trim().max(80).optional(),
    phone: z.string().trim().max(30).optional(),
    alternatePhone: z.string().trim().max(30).optional(),
    address: z.string().trim().max(300).optional(),
    city: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    pincode: z.string().trim().max(20).optional(),
    gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say', '']).optional(),
    dateOfBirth: z
      .string()
      .trim()
      .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Date of birth must be YYYY-MM-DD')
      .optional(),
  })
  .strict()
