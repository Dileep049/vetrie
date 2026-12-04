import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IPaperComponent {
  id: string
  code: string
  name: string
  gradeIds: string[]
}

export type SubjectRequirementType = 'compulsory' | 'optional'

export interface ISubject {
  id: string
  tenantId: string
  schoolId: string
  templateId?: string
  code: string
  name: string
  divisionId: string
  /** Empty means the subject sits directly under the division. */
  departmentId: string
  syllabus: string
  requirementType?: SubjectRequirementType
  optionGroup?: string
  lessonsPerWeek: number
  gradeLessons?: Record<string, number>
  order?: number
  leadId?: string
  gradeIds: string[]
  papers: IPaperComponent[]
  customFields?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

const subjectSchema = defineSchoolScopedSchema(
  {
    templateId: String,
    code: { type: String, required: true },
    name: { type: String, required: true },
    divisionId: { type: String, required: true, index: true },
    departmentId: { type: String, default: '' },
    syllabus: { type: String, default: '' },
    requirementType: { type: String, enum: ['compulsory', 'optional'], default: 'compulsory' },
    optionGroup: { type: String, default: '' },
    lessonsPerWeek: { type: Number, default: 1 },
    gradeLessons: { type: Schema.Types.Mixed, default: {} },
    order: { type: Number, default: 0 },
    leadId: String,
    gradeIds: { type: [String], default: [] },
    papers: { type: [{ id: String, code: String, name: String, gradeIds: [String] }], default: [] },
    customFields: { type: Schema.Types.Mixed, default: {} },
  },
  'subjects',
)
subjectSchema.index({ schoolId: 1, code: 1 }, { unique: true })

export const SubjectModel = model<ISubject>('Subject', subjectSchema)
