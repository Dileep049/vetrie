export const SETUP_STEP_IDS = [
  'profile',
  'year',
  'structure',
  'campus',
  'curriculum',
  'workload',
  'timetable',
  'review',
] as const

export type SetupStepId = (typeof SETUP_STEP_IDS)[number]

/** A step may only run after every step it depends on (when that step is enabled). */
export const SETUP_STEP_DEPENDENCIES: Record<SetupStepId, SetupStepId[]> = {
  profile: [],
  year: [],
  structure: ['profile'],
  campus: ['structure'],
  curriculum: ['structure'],
  workload: ['curriculum'],
  timetable: ['year'],
  review: [],
}

/** Steps that can never be disabled because later data depends on them. */
export const SETUP_LOCKED_STEPS: SetupStepId[] = ['profile', 'year', 'structure', 'review']

export interface SetupStepConfig {
  id: SetupStepId
  enabled: boolean
  required: boolean
  locked?: boolean
  order: number
}

export const DEFAULT_SETUP_STEPS: SetupStepConfig[] = SETUP_STEP_IDS.map((id, order) => ({
  id,
  enabled: true,
  required: !['campus', 'workload'].includes(id),
  locked: false,
  order,
}))

export const CATALOG_LIST_KEYS = [
  'syllabuses',
  'previousBoards',
  'divisionKinds',
  'departmentPresets',
  'designations',
  'headTitles',
  'roomKinds',
  'specialRoomPresets',
  'blockNamePresets',
  'subjectTemplates',
  'paperTemplates',
] as const

export type CatalogListKey = (typeof CATALOG_LIST_KEYS)[number]

export interface CatalogItem {
  id: string
  label: string
  code?: string
  active: boolean
  order: number
  meta?: Record<string, unknown>
}

export type CatalogLists = Record<CatalogListKey, CatalogItem[]>

function items(
  prefix: string,
  rows: Array<string | { label: string; code?: string; meta?: Record<string, unknown> }>,
): CatalogItem[] {
  return rows.map((row, order) => {
    const r = typeof row === 'string' ? { label: row } : row
    const slug = (r.code || r.label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    return { id: `${prefix}-${slug}`, label: r.label, code: r.code, active: true, order, meta: r.meta }
  })
}

export type DesignationRbacRole =
  | 'super_admin'
  | 'principal'
  | 'hod'
  | 'teacher'
  | 'accountant'
  | 'admin'
  | 'counsellor'

export const DESIGNATION_CATEGORIES = [
  'Executive Leadership',
  'Programme Coordinators',
  'Teaching & Specialists',
  'Administration & Finance',
  'Academic Leadership',
] as const

export interface DesignationMeta extends Record<string, unknown> {
  category: (typeof DESIGNATION_CATEGORIES)[number] | string
  defaultRole: DesignationRbacRole
  staffCategory: 'academic' | 'non_academic'
  department?: string
}

export const DEFAULT_DESIGNATION_SPECS: Array<{ label: string; code: string; meta: DesignationMeta }> = [
  // 1. Executive Leadership
  {
    label: 'Head of School',
    code: 'HOS',
    meta: { category: 'Executive Leadership', defaultRole: 'principal', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'Deputy Head of School',
    code: 'DHOS',
    meta: { category: 'Executive Leadership', defaultRole: 'principal', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'Dean of Studies',
    code: 'DOS',
    meta: { category: 'Executive Leadership', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' },
  },

  // 2. Programme Coordinators
  {
    label: 'IB PYP Coordinator',
    code: 'PYP-COORD',
    meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'IB MYP Coordinator',
    code: 'MYP-COORD',
    meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'IBDP Coordinator',
    code: 'IBDP-COORD',
    meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'Cambridge IGCSE Coordinator',
    code: 'IGCSE-COORD',
    meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'Assessment & Examinations Officer',
    code: 'AEO',
    meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' },
  },

  // 3. Teaching & Specialists
  {
    label: 'Homeroom Teacher',
    code: 'HRT',
    meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'Subject Facilitator',
    code: 'SF',
    meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'Teaching Assistant',
    code: 'TA',
    meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'EAL Specialist',
    code: 'EAL',
    meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'SENCO',
    code: 'SENCO',
    meta: { category: 'Teaching & Specialists', defaultRole: 'counsellor', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'University & Career Counsellor',
    code: 'UCC',
    meta: { category: 'Teaching & Specialists', defaultRole: 'counsellor', staffCategory: 'academic', department: 'Academics' },
  },

  // 4. Administration & Finance
  {
    label: 'Bursar / Finance Controller',
    code: 'BFC',
    meta: { category: 'Administration & Finance', defaultRole: 'accountant', staffCategory: 'non_academic', department: 'Finance' },
  },
  {
    label: 'Admissions Officer',
    code: 'AO',
    meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' },
  },
  {
    label: 'Parent Relations Officer',
    code: 'PRO',
    meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' },
  },
  {
    label: 'EdTech & Systems Manager',
    code: 'ETSM',
    meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'IT' },
  },

  // Standard School Roles
  {
    label: 'Head of Section',
    code: 'SEC-HEAD',
    meta: { category: 'Academic Leadership', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'Coordinator',
    code: 'COORD',
    meta: { category: 'Academic Leadership', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' },
  },
  {
    label: 'Supervisor',
    code: 'SUP',
    meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' },
  },
  {
    label: 'Admin Officer',
    code: 'ADMIN-OFF',
    meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' },
  },
]

export function resolveDesignationSpec(designation?: string | null) {
  const target = (designation || '').trim().toLowerCase()
  if (!target) return null
  return (
    DEFAULT_DESIGNATION_SPECS.find(
      (d) => d.label.toLowerCase() === target || d.code.toLowerCase() === target,
    ) ?? null
  )
}

export function platformDefaultCatalog(): CatalogLists {
  return {
    syllabuses: items('syl', ['CBSE', 'ICSE', 'State', 'IGCSE', 'IBDP']),
    previousBoards: items('pbd', [
      { label: 'CBSE', code: 'CBSE' },
      { label: 'CISCE (ICSE / ISC)', code: 'CISCE' },
      { label: 'Andhra Pradesh State Board', code: 'AP-STATE' },
      { label: 'Telangana State Board', code: 'TS-STATE' },
      { label: 'Other Indian State Boards', code: 'OTHER-STATE' },
      { label: 'IB (International Baccalaureate)', code: 'IB' },
      { label: 'Cambridge International (IGCSE)', code: 'IGCSE' },
      { label: 'British Curriculum', code: 'BRITISH' },
      { label: 'American Curriculum', code: 'AMERICAN' },
      { label: 'NIOS', code: 'NIOS' },
      { label: 'Other', code: 'OTHER' },
      { label: 'Not Applicable', code: 'NA' },
    ]),
    divisionKinds: items('dk', [
      { label: 'Pre-Primary', code: 'PP', meta: { kind: 'pre-primary', grades: ['Pre-K', 'K1', 'K2'] } },
      {
        label: 'Primary',
        code: 'PY',
        meta: { kind: 'primary', grades: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5'] },
      },
      { label: 'Middle School', code: 'MS', meta: { kind: 'middle', grades: ['Grade 6', 'Grade 7', 'Grade 8'] } },
      {
        label: 'Senior School',
        code: 'SS',
        meta: {
          kind: 'senior',
          grades: ['Grade 9', 'Grade 10'],
          gradesTo12: ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
        },
      },
    ]),
    departmentPresets: items('dep', ['English', 'Mathematics', 'Sciences', 'Humanities', 'Arts & PE']),
    designations: items('des', DEFAULT_DESIGNATION_SPECS),
    headTitles: items('ht', ['Vice Principal', 'Head of Pre-Primary']),
    roomKinds: items('rk', [
      { label: 'Classroom', code: 'classroom' },
      { label: 'Lab', code: 'lab' },
      { label: 'Library', code: 'library' },
      { label: 'Art', code: 'art' },
      { label: 'Music & Dance', code: 'music-dance' },
      { label: 'Craft', code: 'craft' },
      { label: 'ICT', code: 'ict' },
      { label: 'Sports', code: 'sports' },
      { label: 'Other', code: 'other' },
    ]),
    specialRoomPresets: items('srp', [
      { label: 'Math Lab', code: 'MATH-LAB', meta: { kind: 'lab' } },
      { label: 'Physics Lab', code: 'PHY-LAB', meta: { kind: 'lab' } },
      { label: 'Chemistry Lab', code: 'CHEM-LAB', meta: { kind: 'lab' } },
      { label: 'Biology Lab', code: 'BIO-LAB', meta: { kind: 'lab' } },
      { label: 'Swimming Pool', code: 'SWIM-POOL', meta: { kind: 'sports' } },
      { label: 'Library', code: 'LIB-MAIN', meta: { kind: 'library' } },
      { label: 'ICT Lab', code: 'ICT-LAB', meta: { kind: 'ict' } },
      { label: 'Art Room', code: 'ART-RM', meta: { kind: 'art' } },
      { label: 'Music & Dance', code: 'MUS-RM', meta: { kind: 'music-dance' } },
      { label: 'Sports Hall', code: 'SPORTS-HALL', meta: { kind: 'sports' } },
    ]),
    blockNamePresets: items('bnp', ['Block A', 'Block B', 'Block C', 'Primary Block']),
    subjectTemplates: items('st', [
      { label: 'English Language', code: 'ENG', meta: { department: 'English', lessonsPerWeek: 5 } },
      { label: 'Literature', code: 'LIT', meta: { department: 'English', lessonsPerWeek: 3 } },
      { label: 'Mathematics', code: 'MTH', meta: { department: 'Mathematics', lessonsPerWeek: 6 } },
      { label: 'Physics', code: 'PHY', meta: { department: 'Sciences', lessonsPerWeek: 4 } },
      { label: 'Chemistry', code: 'CHE', meta: { department: 'Sciences', lessonsPerWeek: 4 } },
      { label: 'Biology', code: 'BIO', meta: { department: 'Sciences', lessonsPerWeek: 3 } },
      { label: 'History', code: 'HIS', meta: { department: 'Humanities', lessonsPerWeek: 3 } },
      { label: 'Geography', code: 'GEO', meta: { department: 'Humanities', lessonsPerWeek: 3 } },
      { label: 'Visual Arts', code: 'ART', meta: { department: 'Arts & PE', lessonsPerWeek: 2 } },
      { label: 'Physical Education', code: 'PE', meta: { department: 'Arts & PE', lessonsPerWeek: 2 } },
      { label: 'Music', code: 'MUS', meta: { department: 'Arts & PE', lessonsPerWeek: 1 } },
      { label: 'Assembly', code: 'ASM', meta: { department: '', lessonsPerWeek: 1 } },
    ]),
    paperTemplates: items('pt', [
      {
        label: 'IGCSE Science papers',
        code: 'IGCSE-SCI',
        meta: {
          papers: [
            { code: 'P2', name: 'Paper 2 · Multiple choice (Extended)' },
            { code: 'P4', name: 'Paper 4 · Theory (Extended)' },
            { code: 'P6', name: 'Paper 6 · Alternative to practical' },
          ],
        },
      },
    ]),
  }
}

export const CATALOG_PRESETS = ['default', 'cbse-k12', 'igcse-k12'] as const
export type CatalogPreset = (typeof CATALOG_PRESETS)[number]

/** Presets only adjust which defaults start active; schools can re-enable anything later. */
export function catalogForPreset(preset: string | undefined): CatalogLists {
  const catalog = platformDefaultCatalog()
  const keepSyllabus: Record<string, string[]> = {
    'cbse-k12': ['CBSE'],
    'igcse-k12': ['IGCSE', 'IBDP'],
  }
  const keep = preset ? keepSyllabus[preset] : undefined
  if (keep) {
    catalog.syllabuses = catalog.syllabuses.map((s) => ({ ...s, active: keep.includes(s.label) }))
  }
  if (preset === 'cbse-k12') {
    catalog.paperTemplates = catalog.paperTemplates.map((p) => ({ ...p, active: false }))
  }
  return catalog
}

export const SCHOOL_MANAGE_ROLES = new Set(['super_admin', 'admin', 'principal'])
export const WORKLOAD_APPROVER_ROLES = new Set(['super_admin', 'admin', 'principal', 'hod'])
