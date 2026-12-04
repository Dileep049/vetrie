import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'
import type { StaffCategory } from '../constants/appraisalFramework.js'

export interface IAppraisalKpi {
  key: string
  label: string
  rating: number
}

export interface IAppraisalKra {
  key: string
  label: string
  weight: number
  rating: number
  score: number
  kpis: IAppraisalKpi[]
}

export interface IAppraisalFeedback {
  source: string
  label: string
  weight: number
  score: number
}

export interface IStaffAppraisal {
  id: string
  tenantId: string
  schoolId: string
  staffId: string
  cycle: string
  staffCategory?: StaffCategory
  rating: number
  kraScore?: number
  feedbackScore?: number
  compositeScore?: number
  band: string
  incrementPercent: number
  hrAction: string
  kras?: IAppraisalKra[]
  feedback?: IAppraisalFeedback[]
  remarks?: string
  recordedBy?: string
  recordedAt: string
  createdAt: string
  updatedAt: string
}

const kpiSchema = new Schema(
  { key: String, label: String, rating: Number },
  { _id: false },
)

const kraSchema = new Schema(
  {
    key: String,
    label: String,
    weight: Number,
    rating: Number,
    score: Number,
    kpis: { type: [kpiSchema], default: [] },
  },
  { _id: false },
)

const feedbackSchema = new Schema(
  { source: String, label: String, weight: Number, score: Number },
  { _id: false },
)

const schema = defineSchoolScopedSchema(
  {
    staffId: { type: String, required: true, index: true },
    cycle: { type: String, required: true, index: true },
    staffCategory: String,
    rating: { type: Number, required: true },
    kraScore: Number,
    feedbackScore: Number,
    compositeScore: Number,
    band: { type: String, required: true },
    incrementPercent: { type: Number, required: true },
    hrAction: { type: String, required: true },
    kras: { type: [kraSchema], default: [] },
    feedback: { type: [feedbackSchema], default: [] },
    remarks: String,
    recordedBy: String,
    recordedAt: { type: String, required: true },
  },
  'staff_appraisals',
  [{ staffId: 1 }, { cycle: 1 }],
)

schema.index({ schoolId: 1, staffId: 1, cycle: 1 }, { unique: true })

export const StaffAppraisalModel = model<IStaffAppraisal>('StaffAppraisal', schema)
