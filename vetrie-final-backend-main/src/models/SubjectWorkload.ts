import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IApproval {
  by: string
  at: string
}

export interface IWorkloadAllocation {
  id: string
  gradeId?: string
  sectionId?: string
  sectionName?: string
  groupLabel?: string
  teacherId: string
  lessons: number
  splitClasses?: string
}

export interface IWorkloadResourceReq {
  roomId?: string
  code: string
  name?: string
  count: number
}

export interface ISubjectWorkload {
  id: string
  tenantId: string
  schoolId: string
  subjectId: string
  teacherId: string
  hoursPerWeek: number
  allocations?: IWorkloadAllocation[]
  sectionCountOverrides?: Record<string, number>
  lessonSplitPattern?: string
  resourceRequirements?: IWorkloadResourceReq[]
  hodApproval?: IApproval | null
  principalApproval?: IApproval | null
  createdAt: string
  updatedAt: string
}

const approval = { type: { by: String, at: String }, default: null }

const subjectWorkloadSchema = defineSchoolScopedSchema(
  {
    subjectId: { type: String, required: true, index: true },
    teacherId: { type: String, default: '' },
    hoursPerWeek: { type: Number, default: 0 },
    allocations: {
      type: [
        {
          id: String,
          gradeId: String,
          sectionId: String,
          sectionName: String,
          groupLabel: String,
          teacherId: String,
          lessons: Number,
          splitClasses: String,
        },
      ],
      default: [],
    },
    sectionCountOverrides: { type: Schema.Types.Mixed, default: {} },
    lessonSplitPattern: { type: String, default: '' },
    resourceRequirements: {
      type: [{ roomId: String, code: String, name: String, count: Number }],
      default: [],
    },
    hodApproval: approval,
    principalApproval: approval,
  },
  'subject_workloads',
)
subjectWorkloadSchema.index({ schoolId: 1, subjectId: 1 }, { unique: true })

export const SubjectWorkloadModel = model<ISubjectWorkload>('SubjectWorkload', subjectWorkloadSchema)
