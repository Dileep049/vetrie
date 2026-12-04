import { z } from 'zod'

export const publicCareersApplySchema = z
  .object({
    embedPublicKey: z.string().trim().min(8).max(80).optional(),
    applyToken: z.string().trim().min(8).max(80).optional(),
    jobPostingId: z.string().trim().min(1).max(80).optional(),
    resumeUrl: z.string().trim().max(500).optional(),
    answers: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
    fullName: z.string().trim().max(160).optional(),
    name: z.string().trim().max(160).optional(),
    email: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(30).optional(),
    coverNote: z.string().trim().max(2000).optional(),
    yearsOfExperience: z.union([z.string(), z.number()]).optional(),
    highestQualification: z.string().trim().max(120).optional(),
    expectedCtc: z.union([z.string(), z.number()]).optional(),
  })
  .passthrough()
  .refine(
    (data) => Boolean(data.embedPublicKey?.trim()) || Boolean(data.applyToken?.trim()),
    { message: 'embedPublicKey or applyToken is required', path: ['embedPublicKey'] },
  )
  .refine(
    (data) => {
      if (data.applyToken?.trim()) return true
      return Boolean(data.jobPostingId?.trim())
    },
    { message: 'jobPostingId is required when applying via embed key', path: ['jobPostingId'] },
  )

export type PublicCareersApplyInput = z.infer<typeof publicCareersApplySchema>
