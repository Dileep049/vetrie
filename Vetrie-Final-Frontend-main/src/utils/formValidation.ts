import { z } from 'zod'

export function todayDateInputMax(): string {
  return new Date().toISOString().split('T')[0]
}

export function normalizePhone(value: string): string {
  return value.replace(/[\s-]/g, '')
}

export function isValidPhone(value: string): boolean {
  const normalized = normalizePhone(value)
  return /^(\+91)?[6-9]\d{9}$/.test(normalized)
}

export const requiredText = (label: string, min = 2) =>
  z.string().trim().min(min, `${label} is required`)

export const emailField = (label = 'Email') =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .email('Enter a valid email address')

export const optionalEmailField = () =>
  z
    .union([
      z.literal(''),
      z.string().trim().email('Enter a valid email address'),
    ])

export const phoneField = (label = 'Phone number') =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine(isValidPhone, 'Enter a valid 10-digit mobile number')

export const optionalPhoneField = () =>
  z
    .string()
    .trim()
    .optional()
    .or(z.literal(''))
    .refine((value) => !value || isValidPhone(value), 'Enter a valid 10-digit mobile number')

export const pastDateField = (label = 'Date of birth') =>
  z
    .string()
    .min(1, `${label} is required`)
    .refine((value) => {
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return false
      const today = new Date()
      today.setHours(23, 59, 59, 999)
      return date <= today
    }, `${label} cannot be in the future`)

export const dateField = (label: string) =>
  z.string().min(1, `${label} is required`)

export const academicYearField = (label = 'Preferred academic year') =>
  z
    .string()
    .trim()
    .min(2, `${label} is required`)
    .refine((value) => /\d{4}/.test(value), 'Select or enter a valid academic year (e.g., 2026–2027)')

export const pincodeField = () =>
  z
    .string()
    .trim()
    .min(1, 'Pincode is required')
    .regex(/^\d{6}$/, 'Pincode must be 6 digits')

export const aadhaarField = () =>
  z
    .string()
    .trim()
    .min(1, 'Aadhaar number is required')
    .regex(/^\d{12}$/, 'Aadhaar must be 12 digits')

export const percentageOrCgpaField = () =>
  z
    .string()
    .trim()
    .min(1, 'Percentage / aggregate is required')
    .refine((value) => {
      const num = Number(value)
      if (Number.isNaN(num)) return false
      return (num >= 0 && num <= 100) || (num >= 0 && num <= 10)
    }, 'Enter a valid percentage (0–100) or CGPA (0–10)')
