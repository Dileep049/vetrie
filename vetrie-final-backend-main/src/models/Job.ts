import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IJobPosting {
  id: string
  tenantId: string
  schoolId: string
  title: string
  department: string
  description: string
  positions: number
  status: string
  postedAt: string
  closingDate?: string
  createdAt: string
  updatedAt: string
}

const jobSchema = defineSchoolScopedSchema(
  {
    title: { type: String, required: true },
    department: { type: String, required: true, index: true },
    description: { type: String, required: true },
    positions: { type: Number, required: true },
    status: { type: String, default: 'open' },
    postedAt: { type: String, required: true },
    closingDate: String,
  },
  'job_postings',
)

export const JobModel = model<IJobPosting>('JobPosting', jobSchema)
