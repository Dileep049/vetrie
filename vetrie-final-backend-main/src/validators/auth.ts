import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(128),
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
