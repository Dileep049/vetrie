import { z } from 'zod'

export const publicEnquirySchema = z.object({
  embedPublicKey: z.string().min(8).max(80),
  applicantFirstName: z.string().trim().min(1).max(80).optional(),
  applicantLastName: z.string().trim().min(1).max(80).optional(),
  studentName: z.string().trim().min(1).max(160).optional(),
  applyingForClass: z.string().trim().min(1).max(40),
  parentName: z.string().trim().min(1).max(120),
  parentPhone: z.string().trim().min(7).max(20),
  parentEmail: z.string().trim().email().max(160),
  notes: z.string().trim().max(1000).optional(),
  preferredAcademicYear: z.string().trim().max(20).optional(),
}).refine(
  (data) => Boolean(data.studentName?.trim()) || Boolean(data.applicantFirstName?.trim()),
  { message: 'Student name is required', path: ['studentName'] },
)

export type PublicEnquiryInput = z.infer<typeof publicEnquirySchema>
