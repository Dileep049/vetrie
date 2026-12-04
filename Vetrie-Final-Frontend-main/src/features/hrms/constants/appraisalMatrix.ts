export type AppraisalBandId =
  | 'outstanding'
  | 'high_performer'
  | 'meets_expectations'
  | 'needs_improvement'
  | 'poor'

export type AppraisalHrAction =
  | 'Promotion + Bonus'
  | 'Increment'
  | 'Standard Increment'
  | 'PIP'
  | 'Strict Action'

export interface AppraisalBand {
  id: AppraisalBandId
  label: string
  min: number
  max: number
  incrementMin: number
  incrementMax: number
  hrAction: AppraisalHrAction
  isTop: boolean
  isLow: boolean
}

export const APPRAISAL_BANDS: AppraisalBand[] = [
  { id: 'outstanding', label: 'Outstanding', min: 4.5, max: 5, incrementMin: 15, incrementMax: 20, hrAction: 'Promotion + Bonus', isTop: true, isLow: false },
  { id: 'high_performer', label: 'High Performer', min: 3.5, max: 4.49, incrementMin: 10, incrementMax: 15, hrAction: 'Increment', isTop: true, isLow: false },
  { id: 'meets_expectations', label: 'Meets Expectations', min: 2.5, max: 3.49, incrementMin: 6, incrementMax: 10, hrAction: 'Standard Increment', isTop: false, isLow: false },
  { id: 'needs_improvement', label: 'Needs Improvement', min: 1.5, max: 2.49, incrementMin: 0, incrementMax: 5, hrAction: 'PIP', isTop: false, isLow: true },
  { id: 'poor', label: 'Poor', min: 0, max: 1.49, incrementMin: 0, incrementMax: 0, hrAction: 'Strict Action', isTop: false, isLow: true },
]

export function resolveAppraisalBand(rating: number): AppraisalBand {
  if (rating >= 4.5) return APPRAISAL_BANDS[0]
  if (rating >= 3.5) return APPRAISAL_BANDS[1]
  if (rating >= 2.5) return APPRAISAL_BANDS[2]
  if (rating >= 1.5) return APPRAISAL_BANDS[3]
  return APPRAISAL_BANDS[4]
}

export function defaultIncrementPercent(band: AppraisalBand): number {
  return Math.round(((band.incrementMin + band.incrementMax) / 2) * 10) / 10
}

export function clampIncrementPercent(band: AppraisalBand, value: number): number {
  return Math.min(band.incrementMax, Math.max(band.incrementMin, value))
}
