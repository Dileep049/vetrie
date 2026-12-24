import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type FamilyStatus = 'active' | 'pipeline' | 'inactive'

export interface IPendingFamilyMatchReview {
  id: string
  candidateEntityType: 'student' | 'parent' | 'admission'
  candidateEntityId: string
  candidateName: string
  matchingParentName: string
  matchReason: string
  status: 'pending' | 'linked' | 'rejected'
  createdAt: string
  resolvedBy?: string
  resolvedAt?: string
}

export interface IFamilyHistoryEntry {
  id: string
  action: string
  actor: string
  detail: string
  timestamp: string
}

export interface IFamily {
  id: string
  tenantId: string
  schoolId: string
  familyCode: string
  familyName: string
  primaryParentId?: string
  parentIds: string[]
  studentIds: string[]
  admissionIds: string[]
  status: FamilyStatus
  academicYears: string[]
  campus?: string
  notes?: string
  pendingMatchReviews: IPendingFamilyMatchReview[]
  history: IFamilyHistoryEntry[]
  createdAt: string
  updatedAt: string
}

const schema = defineSchoolScopedSchema(
  {
    familyCode: { type: String, required: true },
    familyName: { type: String, required: true },
    primaryParentId: { type: String, index: true },
    parentIds: { type: [String], default: [], index: true },
    studentIds: { type: [String], default: [], index: true },
    admissionIds: { type: [String], default: [], index: true },
    status: { type: String, enum: ['active', 'pipeline', 'inactive'], default: 'active', index: true },
    academicYears: { type: [String], default: [] },
    campus: String,
    notes: String,
    pendingMatchReviews: { type: [Schema.Types.Mixed], default: [] },
    history: { type: [Schema.Types.Mixed], default: [] },
  },
  'families',
)

schema.index({ schoolId: 1, familyCode: 1 }, { unique: true })

export const FamilyModel = model<IFamily>('Family', schema)
