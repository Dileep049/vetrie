export type StaffMember = {
  id: string
  name: string
  role: string
  department?: string
}

export type SubjectTemplate = {
  id: string
  name: string
  code: string
  department: string
  lessonsPerWeek: number
}

export type Department = {
  id: string
  name: string
}

export const DEPARTMENTS: Department[] = [
  { id: 'dept-eng', name: 'English' },
  { id: 'dept-math', name: 'Mathematics' },
  { id: 'dept-sci', name: 'Sciences' },
  { id: 'dept-hum', name: 'Humanities' },
  { id: 'dept-arts', name: 'Arts & PE' },
]

export const MOCK_STAFF: StaffMember[] = [
  { id: 'st-1', name: 'Aisha Rahman', role: 'Principal' },
  { id: 'st-2', name: 'Daniel Okoro', role: 'Deputy Principal' },
  { id: 'st-3', name: 'Priya Nair', role: 'HOD', department: 'English' },
  { id: 'st-4', name: 'James Chen', role: 'HOD', department: 'Mathematics' },
  { id: 'st-5', name: 'Sofia Alvarez', role: 'HOD', department: 'Sciences' },
  { id: 'st-6', name: 'Mark Hughes', role: 'Teacher', department: 'English' },
  { id: 'st-7', name: 'Fatima Zahra', role: 'Teacher', department: 'Mathematics' },
  { id: 'st-8', name: 'Leo Martins', role: 'Teacher', department: 'Sciences' },
  { id: 'st-9', name: 'Nora Kim', role: 'Teacher', department: 'Humanities' },
  { id: 'st-10', name: 'Omar Haddad', role: 'Teacher', department: 'Arts & PE' },
  { id: 'st-11', name: 'Elena Rossi', role: 'Coordinator' },
  { id: 'st-12', name: 'Tomás Silva', role: 'Coordinator' },
  { id: 'st-13', name: 'Ravi Menon', role: 'Vice Principal' },
  { id: 'st-14', name: 'Grace Liu', role: 'Admin Officer' },
]

export const SUBJECT_TEMPLATES: SubjectTemplate[] = [
  { id: 'sub-eng', name: 'English Language', code: 'ENG', department: 'English', lessonsPerWeek: 5 },
  { id: 'sub-lit', name: 'Literature', code: 'LIT', department: 'English', lessonsPerWeek: 3 },
  { id: 'sub-math', name: 'Mathematics', code: 'MTH', department: 'Mathematics', lessonsPerWeek: 6 },
  { id: 'sub-phy', name: 'Physics', code: 'PHY', department: 'Sciences', lessonsPerWeek: 4 },
  { id: 'sub-che', name: 'Chemistry', code: 'CHE', department: 'Sciences', lessonsPerWeek: 4 },
  { id: 'sub-bio', name: 'Biology', code: 'BIO', department: 'Sciences', lessonsPerWeek: 3 },
  { id: 'sub-his', name: 'History', code: 'HIS', department: 'Humanities', lessonsPerWeek: 3 },
  { id: 'sub-geo', name: 'Geography', code: 'GEO', department: 'Humanities', lessonsPerWeek: 3 },
  { id: 'sub-art', name: 'Visual Arts', code: 'ART', department: 'Arts & PE', lessonsPerWeek: 2 },
  { id: 'sub-pe', name: 'Physical Education', code: 'PE', department: 'Arts & PE', lessonsPerWeek: 2 },
  { id: 'sub-mus', name: 'Music', code: 'MUS', department: 'Arts & PE', lessonsPerWeek: 1 },
  { id: 'sub-asm', name: 'Assembly', code: 'ASM', department: '', lessonsPerWeek: 1 },
]

export type PaperTemplate = { code: string; name: string }

export const IGCSE_SCIENCE_PAPERS: PaperTemplate[] = [
  { code: 'P2', name: 'Paper 2 · Multiple choice (Extended)' },
  { code: 'P4', name: 'Paper 4 · Theory (Extended)' },
  { code: 'P6', name: 'Paper 6 · Alternative to practical' },
]

export const DESIGNATIONS = [
  'Head of Section',
  'Coordinator',
  'Supervisor',
  'Admin Officer',
] as const

export const SPECIAL_ROOM_PRESETS: { name: string; kind: RoomKind }[] = [
  { name: 'Science Lab', kind: 'lab' },
  { name: 'Library', kind: 'library' },
  { name: 'ICT Lab', kind: 'ict' },
  { name: 'Art Room', kind: 'art' },
  { name: 'Music & Dance', kind: 'music-dance' },
  { name: 'Sports Hall', kind: 'sports' },
]

export const MOCK_ROOMS = ['A101', 'A102', 'Lab-1', 'Lab-2', 'Hall-North', 'Gym']

export const SYLLABUS_OPTIONS = ['CBSE', 'ICSE', 'IGCSE', 'IBDP', 'National']

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

export type DivisionKind = 'pre-primary' | 'primary' | 'middle' | 'senior'

export type SeniorSpan = 'to-10' | 'to-12'

export type HeadTitle = 'Vice Principal' | 'Head of Pre-Primary'

export type RoomKind =
  | 'classroom'
  | 'lab'
  | 'library'
  | 'art'
  | 'music-dance'
  | 'craft'
  | 'ict'
  | 'sports'
  | 'other'

export const DIVISION_KINDS: {
  kind: DivisionKind
  name: string
  grades: string[]
  gradesTo12?: string[]
}[] = [
  { kind: 'pre-primary', name: 'Pre-Primary', grades: ['Pre-K', 'K1', 'K2'] },
  {
    kind: 'primary',
    name: 'Primary',
    grades: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5'],
  },
  { kind: 'middle', name: 'Middle School', grades: ['Grade 6', 'Grade 7', 'Grade 8'] },
  {
    kind: 'senior',
    name: 'Senior School',
    grades: ['Grade 9', 'Grade 10'],
    gradesTo12: ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
  },
]

export function gradesForDivision(kind: DivisionKind, span: SeniorSpan = 'to-12'): string[] {
  const entry = DIVISION_KINDS.find((d) => d.kind === kind)
  if (!entry) return []
  if (kind === 'senior' && span === 'to-12') return entry.gradesTo12 ?? entry.grades
  return entry.grades
}

export const ACADEMIC_YEARS = ['2026–27', '2027–28', '2028–29', '2029–30', '2030–31']

export const HEAD_TITLES: HeadTitle[] = ['Vice Principal', 'Head of Pre-Primary']

export const ROOM_KINDS: { kind: RoomKind; label: string }[] = [
  { kind: 'classroom', label: 'Classroom' },
  { kind: 'lab', label: 'Lab' },
  { kind: 'library', label: 'Library' },
  { kind: 'art', label: 'Art' },
  { kind: 'music-dance', label: 'Music & Dance' },
  { kind: 'craft', label: 'Craft' },
  { kind: 'ict', label: 'ICT' },
  { kind: 'sports', label: 'Sports' },
  { kind: 'other', label: 'Other' },
]

export const DIVISION_CODE_PREFIX: Record<DivisionKind, string> = {
  'pre-primary': 'PP',
  primary: 'PY',
  middle: 'MS',
  senior: 'SS',
}

export const BLOCK_NAME_PRESETS = ['Block A', 'Block B', 'Block C', 'Primary Block']
