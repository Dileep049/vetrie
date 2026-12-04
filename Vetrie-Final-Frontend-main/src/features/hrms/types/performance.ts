import type { AppraisalBand } from '../constants/appraisalMatrix'

export interface PerformanceDepartmentRow {
  department: string
  avgRating: number
  appraised: number
  topPerformersPct: number
  lowPerformersPct: number
  trend: 'up' | 'flat' | 'down'
}

export interface PerformanceStaffRow {
  staffId: string
  name: string
  employeeId: string
  department: string
  designation: string
  rating: number
  kraScore?: number | null
  feedbackScore?: number | null
  compositeScore?: number | null
  staffCategory?: string
  band: string
  incrementPercent: number
  hrAction: string
  status: string
}

export interface PerformanceAnalytics {
  cycle: string
  previousCycle: string
  kpis: {
    avgRating: number
    topPerformersPct: number
    lowPerformersPct: number
    appraised: number
    eligible: number
  }
  departments: PerformanceDepartmentRow[]
  bandDistribution: { band: string; count: number }[]
  yearOnYear: { cycle: string; avgRating: number; count: number }[]
  topVsLowByDepartment: { department: string; top: number; low: number }[]
  attrition: {
    exited: number
    byBand: { band: string; count: number; sharePct: number }[]
  }
  hrActions: { hrAction: string; count: number }[]
  staff: PerformanceStaffRow[]
  availableCycles: string[]
  bands: AppraisalBand[]
}
