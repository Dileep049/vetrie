import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type GenerationJobStatus =
  | 'queued'
  | 'validating'
  | 'generating'
  | 'optimizing'
  | 'completed'
  | 'blocked'
  | 'failed'
  | 'cancelled'

export interface IGenerationQualitySummary {
  totalRequired: number
  placedCount: number
  unplacedCount: number
  hardViolations: number
  softPenaltyScore: number
  teacherGapScore: number
  subjectSpreadScore: number
}

export interface IUnplacedLesson {
  className: string
  sectionName: string
  subjectName: string
  teacherName: string
  duration: number
  reason: string
}

export interface ITimetableGenerationJob {
  id: string
  tenantId: string
  schoolId: string
  academicYearId: string
  divisionId?: string
  targetVersionId?: string
  sourceVersionId?: string
  status: GenerationJobStatus
  progress: number
  config: Record<string, unknown>
  readinessReport?: Record<string, unknown>
  qualitySummary?: IGenerationQualitySummary
  unplacedLessons?: IUnplacedLesson[]
  startedAt?: string
  completedAt?: string
  createdBy?: string
  error?: string
  createdAt: string
  updatedAt: string
}

const timetableGenerationJobSchema = defineSchoolScopedSchema(
  {
    academicYearId: { type: String, required: true, index: true },
    divisionId: { type: String, default: '' },
    targetVersionId: String,
    sourceVersionId: String,
    status: {
      type: String,
      enum: [
        'queued',
        'validating',
        'generating',
        'optimizing',
        'completed',
        'blocked',
        'failed',
        'cancelled',
      ],
      default: 'queued',
      index: true,
    },
    progress: { type: Number, default: 0 },
    config: { type: Schema.Types.Mixed, default: {} },
    readinessReport: { type: Schema.Types.Mixed, default: undefined },
    qualitySummary: { type: Schema.Types.Mixed, default: undefined },
    unplacedLessons: { type: [Schema.Types.Mixed], default: [] },
    startedAt: String,
    completedAt: String,
    createdBy: String,
    error: String,
  },
  'timetable_generation_jobs',
  [{ schoolId: 1, academicYearId: 1, createdAt: -1 }],
)

export const TimetableGenerationJobModel = model<ITimetableGenerationJob>(
  'TimetableGenerationJob',
  timetableGenerationJobSchema,
)
