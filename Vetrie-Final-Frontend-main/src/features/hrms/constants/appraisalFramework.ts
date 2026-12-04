export const KPI_RATING_SCALE = [
  { value: 5, label: 'Outstanding' },
  { value: 4, label: 'Exceeds Expectations' },
  { value: 3, label: 'Meets Expectations' },
  { value: 2, label: 'Needs Improvement' },
  { value: 1, label: 'Unsatisfactory' },
] as const

export type StaffCategory = 'academic' | 'non_academic'
export type FeedbackSource = 'manager' | 'peers' | 'students' | 'self'

export interface FrameworkKpi {
  key: string
  label: string
}

export interface FrameworkKra {
  key: string
  label: string
  weight: number
  kpis: FrameworkKpi[]
}

export interface FrameworkFeedbackSource {
  source: FeedbackSource
  label: string
  weight: number
}

export const ACADEMIC_KRAS: FrameworkKra[] = [
  {
    key: 'teaching',
    label: 'Teaching Effectiveness',
    weight: 0.4,
    kpis: [
      { key: 'lesson_delivery', label: 'Lesson delivery' },
      { key: 'student_engagement', label: 'Student engagement' },
      { key: 'classroom_management', label: 'Classroom management' },
    ],
  },
  {
    key: 'student',
    label: 'Student Performance',
    weight: 0.3,
    kpis: [
      { key: 'assessment_outcomes', label: 'Assessment outcomes' },
      { key: 'learning_progress', label: 'Learning progress' },
    ],
  },
  {
    key: 'admin',
    label: 'Administrative Duties',
    weight: 0.2,
    kpis: [
      { key: 'records_compliance', label: 'Records & compliance' },
      { key: 'assigned_duties', label: 'Assigned duties' },
    ],
  },
  {
    key: 'development',
    label: 'Professional Development',
    weight: 0.1,
    kpis: [
      { key: 'training_completed', label: 'Training completed' },
      { key: 'subject_knowledge', label: 'Subject knowledge' },
    ],
  },
]

export const NON_ACADEMIC_KRAS: FrameworkKra[] = [
  {
    key: 'data',
    label: 'Data Accuracy',
    weight: 0.4,
    kpis: [
      { key: 'error_rate', label: 'Error rate' },
      { key: 'record_completeness', label: 'Record completeness' },
    ],
  },
  {
    key: 'system',
    label: 'System Management',
    weight: 0.3,
    kpis: [
      { key: 'sop_adherence', label: 'SOP adherence' },
      { key: 'system_reliability', label: 'System reliability' },
    ],
  },
  {
    key: 'process',
    label: 'Process Efficiency',
    weight: 0.2,
    kpis: [
      { key: 'turnaround_time', label: 'Turnaround time' },
      { key: 'process_compliance', label: 'Process compliance' },
    ],
  },
  {
    key: 'support',
    label: 'Stakeholder Support',
    weight: 0.1,
    kpis: [
      { key: 'response_quality', label: 'Response quality' },
      { key: 'service_follow_through', label: 'Service follow-through' },
    ],
  },
]

export const ACADEMIC_FEEDBACK: FrameworkFeedbackSource[] = [
  { source: 'manager', label: 'Manager', weight: 0.5 },
  { source: 'peers', label: 'Peers', weight: 0.2 },
  { source: 'students', label: 'Students', weight: 0.2 },
  { source: 'self', label: 'Self', weight: 0.1 },
]

export const NON_ACADEMIC_FEEDBACK: FrameworkFeedbackSource[] = [
  { source: 'manager', label: 'Manager', weight: 0.5 },
  { source: 'peers', label: 'Peers', weight: 0.3 },
  { source: 'self', label: 'Self', weight: 0.2 },
]

export const KRA_SCORE_WEIGHT = 0.8
export const FEEDBACK_SCORE_WEIGHT = 0.2

export function inferStaffCategory(
  department?: string,
  explicit?: string | null,
  employmentType?: string | null,
): StaffCategory {
  if (explicit === 'academic' || explicit === 'non_academic') return explicit
  if (employmentType === 'teaching') return 'academic'
  if (department === 'Academics') return 'academic'
  return 'non_academic'
}

export function getFramework(category: StaffCategory) {
  return category === 'academic'
    ? { kras: ACADEMIC_KRAS, feedback: ACADEMIC_FEEDBACK }
    : { kras: NON_ACADEMIC_KRAS, feedback: NON_ACADEMIC_FEEDBACK }
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function clampIntRating(value: number): number {
  const n = Math.round(value)
  return Math.min(5, Math.max(1, n))
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 3
  return Math.min(5, Math.max(1, value))
}

export interface ComputedKpi {
  key: string
  label: string
  rating: number
}

export interface ComputedKra {
  key: string
  label: string
  weight: number
  rating: number
  score: number
  kpis: ComputedKpi[]
}

export interface ComputedFeedback {
  source: FeedbackSource
  label: string
  weight: number
  score: number
}

export interface ComputedEvaluation {
  staffCategory: StaffCategory
  kras: ComputedKra[]
  kraScore: number
  feedback: ComputedFeedback[]
  feedbackScore: number
  compositeScore: number
}

export function computeEvaluation(input: {
  staffCategory: StaffCategory
  kpiRatings?: Record<string, number>
  feedbackScores?: Record<string, number>
}): ComputedEvaluation {
  const framework = getFramework(input.staffCategory)
  const kpiRatings = input.kpiRatings ?? {}
  const feedbackScores = input.feedbackScores ?? {}

  const kras: ComputedKra[] = framework.kras.map((kra) => {
    const kpis = kra.kpis.map((kpi) => ({
      key: kpi.key,
      label: kpi.label,
      rating: clampIntRating(Number(kpiRatings[`${kra.key}:${kpi.key}`] ?? 3)),
    }))
    const rating = round2(kpis.reduce((sum, k) => sum + k.rating, 0) / kpis.length)
    return {
      key: kra.key,
      label: kra.label,
      weight: kra.weight,
      rating,
      score: round2(kra.weight * rating),
      kpis,
    }
  })
  const kraScore = round2(kras.reduce((sum, kra) => sum + kra.weight * kra.rating, 0))

  const feedback: ComputedFeedback[] = framework.feedback.map((src) => ({
    source: src.source,
    label: src.label,
    weight: src.weight,
    score: round2(clampScore(Number(feedbackScores[src.source] ?? 3))),
  }))
  const feedbackScore = round2(feedback.reduce((sum, row) => sum + row.weight * row.score, 0))
  const compositeScore = round2(kraScore * KRA_SCORE_WEIGHT + feedbackScore * FEEDBACK_SCORE_WEIGHT)

  return {
    staffCategory: input.staffCategory,
    kras,
    kraScore,
    feedback,
    feedbackScore,
    compositeScore,
  }
}

export function kpiRatingsFromKras(kras: ComputedKra[]): Record<string, number> {
  const next: Record<string, number> = {}
  for (const kra of kras) {
    for (const kpi of kra.kpis) {
      next[`${kra.key}:${kpi.key}`] = kpi.rating
    }
  }
  return next
}

export function feedbackScoresFromRows(rows: ComputedFeedback[]): Record<string, number> {
  const next: Record<string, number> = {}
  for (const row of rows) next[row.source] = row.score
  return next
}
