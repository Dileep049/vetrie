import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  ACADEMIC_YEARS,
  DIVISION_CODE_PREFIX,
  DIVISION_KINDS,
  gradesForDivision,
  MOCK_STAFF,
  SUBJECT_TEMPLATES,
  type DivisionKind,
  type HeadTitle,
  type RoomKind,
  type SeniorSpan,
  type StaffMember,
} from '../mock/catalog'

export type CapacityMode = 'fixed' | 'dynamic'

export type Section = {
  id: string
  name: string
  capacityMode: CapacityMode
  capacity: number
  classTeacherIds: string[]
}

export type Grade = {
  id: string
  name: string
  capacityMode: CapacityMode
  capacity: number
  coordinatorId: string
  sections: Section[]
}

export type LeadershipMember = {
  id: string
  staffId: string
  designation: string
}

export type Division = {
  id: string
  kind: DivisionKind
  name: string
  syllabuses: string[]
  seniorSpan?: SeniorSpan
  grades: Grade[]
  leadership: LeadershipMember[]
}

export type Room = {
  id: string
  number: string
  kind: RoomKind
  gradeId?: string
  sectionId?: string
  capacity?: number
  buildingId?: string
  floorId?: string
}

export type Floor = {
  id: string
  name: string
  rooms: Room[]
}

export type Building = {
  id: string
  name: string
  floors: Floor[]
}

export type Block = {
  id: string
  name: string
  divisionId: string
  buildings: Building[]
  specialRooms: Room[]
}

export type LowerHead = {
  staffId: string
  title: HeadTitle
}

export type PaperComponent = {
  id: string
  code: string
  name: string
  gradeIds: string[]
}

export type CurriculumSubject = {
  id: string
  templateId: string
  name: string
  code: string
  /** Empty string means the subject sits directly under the division. */
  department: string
  divisionId: string
  syllabus: string
  lessonsPerWeek: number
  leadId: string
  gradeIds: string[]
  papers: PaperComponent[]
}

export type WorkloadAssignment = {
  subjectId: string
  teacherId: string
  hodApproved: boolean
  principalApproved: boolean
}

export type BreakSlot = {
  id: string
  label: string
  start: string
  end: string
}

export type TimetableConfig = {
  dayStart: string
  dayEnd: string
  lessonsPerDay: number
  lessonMinutes: number
  breaks: BreakSlot[]
  assemblySlot: string
}

export type Term = {
  id: string
  name: string
  start: string
  end: string
}

export type Holiday = {
  id: string
  date: string
  name: string
}

export type SetupState = {
  currentStep: number
  completed: boolean
  schoolName: string
  principalId: string
  vicePrincipalId: string
  yearLabel: string
  terms: Term[]
  weekends: boolean[]
  holidays: Holiday[]
  lowerHead: LowerHead
  upperCoordinatorId: string
  divisions: Division[]
  blocks: Block[]
  selectedDepartmentIds: string[]
  subjects: CurriculumSubject[]
  workload: WorkloadAssignment[]
  timetable: TimetableConfig
}

const STORAGE_KEY = 'school-setup-mockup-v3'

const KIND_ORDER: DivisionKind[] = ['pre-primary', 'primary', 'middle', 'senior']

export const STEPS = [
  { id: 'welcome', label: 'Welcome', short: 'Start' },
  { id: 'year', label: 'Academic year', short: 'Year' },
  { id: 'structure', label: 'Structure', short: 'Structure' },
  { id: 'campus', label: 'Campus', short: 'Campus' },
  { id: 'curriculum', label: 'Curriculum', short: 'Subjects' },
  { id: 'workload', label: 'Staff workload', short: 'Workload' },
  { id: 'timetable', label: 'Timetable', short: 'Slots' },
  { id: 'review', label: 'Review & finish', short: 'Finish' },
] as const

export function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

export function toMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export function toTime(mins: number): string {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function breakMinutes(brk: BreakSlot): number {
  return Math.max(0, toMinutes(brk.end) - toMinutes(brk.start))
}

export function sectionShortName(gradeName: string, index: number): string {
  const letter = String.fromCharCode(65 + index)
  if (gradeName === 'Pre-K') return `Pre-K ${letter}`
  if (/^K\d$/.test(gradeName)) return `${gradeName}${letter}`
  const num = gradeName.match(/(\d+)/)
  if (num) return `${num[1]}${letter}`
  return `${gradeName} ${letter}`
}

function makeSection(name: string, classTeacherIds: string[] = []): Section {
  return {
    id: uid('sec'),
    name,
    capacityMode: 'fixed',
    capacity: 30,
    classTeacherIds,
  }
}

function makeGrade(name: string, sections: Section[]): Grade {
  return {
    id: uid('grd'),
    name,
    capacityMode: 'fixed',
    capacity: 30,
    coordinatorId: '',
    sections,
  }
}

export function sortDivisions(divisions: Division[]): Division[] {
  return [...divisions].sort(
    (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind),
  )
}

export function divisionCodePrefix(kind: DivisionKind): string {
  return DIVISION_CODE_PREFIX[kind]
}

export function createDivision(
  kind: DivisionKind,
  syllabus = 'CBSE',
  seniorSpan: SeniorSpan = 'to-12',
  options?: { primaryDemo?: boolean },
): Division {
  const names = gradesForDivision(kind, seniorSpan)
  const grades = names.map((name) => {
    if (options?.primaryDemo && name === 'Grade 1') {
      return makeGrade(name, [makeSection('1A', ['st-6']), makeSection('1B', ['st-7'])])
    }
    return makeGrade(name, [makeSection(sectionShortName(name, 0))])
  })
  const label = DIVISION_KINDS.find((d) => d.kind === kind)?.name ?? kind
  return {
    id: uid('div'),
    kind,
    name: label,
    syllabuses: [syllabus],
    seniorSpan: kind === 'senior' ? seniorSpan : undefined,
    grades,
    leadership: [],
  }
}

export function applySeniorSpan(division: Division, span: SeniorSpan): Division {
  const names = gradesForDivision('senior', span)
  const grades = names.map((name) => {
    const existing = division.grades.find((g) => g.name === name)
    if (existing) return existing
    return makeGrade(name, [makeSection(sectionShortName(name, 0))])
  })
  return { ...division, seniorSpan: span, grades }
}

export function blockLetter(blockName: string): string {
  const stripped = blockName.replace(/block/i, '').trim()
  return (stripped[0] ?? blockName[0] ?? 'B').toUpperCase()
}

export function roomNumber(blockName: string, floorIndex: number, seq: number): string {
  return `${blockLetter(blockName)}-${floorIndex}-${String(seq).padStart(2, '0')}`
}

export function floorLabel(index: number): string {
  if (index === 0) return 'Ground floor'
  const suffix = index === 1 ? 'st' : index === 2 ? 'nd' : index === 3 ? 'rd' : 'th'
  return `${index}${suffix} floor`
}

export function buildPrimaryBlock(division: Division): Block {
  const name = 'Primary Block'
  const floors: Floor[] = []
  for (let i = 0; i < division.grades.length; i += 2) {
    const floorIndex = floors.length
    const rooms: Room[] = []
    for (const grade of division.grades.slice(i, i + 2)) {
      for (const section of grade.sections) {
        rooms.push({
          id: uid('room'),
          number: roomNumber(name, floorIndex, rooms.length + 1),
          kind: 'classroom',
          gradeId: grade.id,
          sectionId: section.id,
          capacity: section.capacity,
        })
      }
    }
    floors.push({ id: uid('flr'), name: floorLabel(floorIndex), rooms })
  }
  const building: Building = { id: uid('bld'), name: 'Main Building', floors }
  const specialRooms: Room[] = [
    { id: uid('room'), number: 'Library', kind: 'library' },
    { id: uid('room'), number: 'Art Room', kind: 'art' },
    { id: uid('room'), number: 'Music & Dance', kind: 'music-dance' },
    { id: uid('room'), number: 'Craft Room', kind: 'craft' },
  ]
  return {
    id: uid('blk'),
    name,
    divisionId: division.id,
    buildings: [building],
    specialRooms,
  }
}

function mapBlockRooms(block: Block, fn: (room: Room) => Room): Block {
  return {
    ...block,
    buildings: block.buildings.map((b) => ({
      ...b,
      floors: b.floors.map((f) => ({ ...f, rooms: f.rooms.map(fn) })),
    })),
  }
}

export function pruneBlocks(blocks: Block[], division: Division): Block[] {
  const gradeIds = new Set(division.grades.map((g) => g.id))
  const sectionIds = new Set(division.grades.flatMap((g) => g.sections.map((s) => s.id)))
  return blocks.map((block) => {
    if (block.divisionId !== division.id) return block
    return mapBlockRooms(block, (room) => ({
      ...room,
      gradeId: room.gradeId && gradeIds.has(room.gradeId) ? room.gradeId : undefined,
      sectionId: room.sectionId && sectionIds.has(room.sectionId) ? room.sectionId : undefined,
    }))
  })
}

export function retargetBlock(
  block: Block,
  divisionId: string,
  divisions: Division[],
): Block {
  const division = divisions.find((d) => d.id === divisionId)
  const next = { ...block, divisionId }
  if (!division) {
    return mapBlockRooms(next, (room) => ({
      ...room,
      gradeId: undefined,
      sectionId: undefined,
    }))
  }
  return pruneBlocks([next], division)[0]
}

export function blockRooms(block: Block): Room[] {
  return block.buildings.flatMap((b) => b.floors.flatMap((f) => f.rooms))
}

export function campusStats(blocks: Block[]) {
  let buildings = 0
  let floors = 0
  let classrooms = 0
  let otherRooms = 0
  let special = 0
  for (const block of blocks) {
    buildings += block.buildings.length
    floors += block.buildings.reduce((n, b) => n + b.floors.length, 0)
    for (const room of blockRooms(block)) {
      if (room.kind === 'classroom') classrooms += 1
      else otherRooms += 1
    }
    special += block.specialRooms.length
  }
  return { buildings, floors, classrooms, otherRooms, special }
}

export function subjectFromTemplate(
  templateId: string,
  division: Division,
): CurriculumSubject | null {
  const t = SUBJECT_TEMPLATES.find((item) => item.id === templateId)
  if (!t) return null
  return {
    id: uid('cs'),
    templateId: t.id,
    name: t.name,
    code: `${divisionCodePrefix(division.kind)}${t.code}`,
    department: t.department,
    divisionId: division.id,
    syllabus: division.syllabuses[0] ?? '',
    lessonsPerWeek: t.lessonsPerWeek,
    leadId: defaultLeadFor(t.department),
    gradeIds: division.grades.map((g) => g.id),
    papers: [],
  }
}

export function defaultLeadFor(department: string): string {
  if (!department) return 'st-11'
  return (
    MOCK_STAFF.find((s) => s.role === 'HOD' && s.department === department)?.id ??
    MOCK_STAFF.find((s) => s.department === department)?.id ??
    'st-6'
  )
}

function defaultState(): SetupState {
  const primary = createDivision('primary', 'CBSE', 'to-12', { primaryDemo: true })
  primary.leadership = [{ id: uid('ldr'), staffId: 'st-12', designation: 'Head of Section' }]
  const subjects = ['sub-eng', 'sub-math', 'sub-pe', 'sub-asm']
    .map((id) => subjectFromTemplate(id, primary))
    .filter((s): s is CurriculumSubject => s !== null)
  return {
    currentStep: 0,
    completed: false,
    schoolName: 'Greenfield Academy',
    principalId: 'st-1',
    vicePrincipalId: 'st-13',
    yearLabel: '2026–27',
    terms: [
      { id: uid('trm'), name: 'Term 1', start: '2026-06-01', end: '2026-09-30' },
      { id: uid('trm'), name: 'Term 2', start: '2026-10-12', end: '2026-12-18' },
      { id: uid('trm'), name: 'Term 3', start: '2027-01-04', end: '2027-03-31' },
    ],
    weekends: [false, false, false, false, false, true, true],
    holidays: [
      { id: uid('hol'), date: '2026-08-15', name: 'Independence Day' },
      { id: uid('hol'), date: '2026-10-02', name: 'Gandhi Jayanti' },
      { id: uid('hol'), date: '2026-11-09', name: 'Diwali' },
    ],
    lowerHead: { staffId: 'st-2', title: 'Vice Principal' },
    upperCoordinatorId: 'st-11',
    divisions: [primary],
    blocks: [buildPrimaryBlock(primary)],
    selectedDepartmentIds: ['dept-eng', 'dept-math', 'dept-sci', 'dept-arts'],
    subjects,
    workload: [],
    timetable: {
      dayStart: '08:00',
      dayEnd: '15:30',
      lessonsPerDay: 9,
      lessonMinutes: 35,
      breaks: [
        { id: uid('brk'), label: 'Morning break', start: '10:05', end: '10:15' },
        { id: uid('brk'), label: 'Lunch', start: '12:00', end: '12:30' },
      ],
      assemblySlot: 'Daily 08:00',
    },
  }
}

export function isValidCapacityCombo(
  gradeMode: CapacityMode,
  sectionMode: CapacityMode,
): boolean {
  // Dynamic grade + fixed section is not allowed
  if (gradeMode === 'dynamic' && sectionMode === 'fixed') return false
  return true
}

export function countSections(state: SetupState): number {
  return state.divisions.reduce(
    (sum, d) => sum + d.grades.reduce((gSum, g) => gSum + g.sections.length, 0),
    0,
  )
}

export function allGrades(state: SetupState): Grade[] {
  return state.divisions.flatMap((d) => d.grades)
}

export function hasLowerSchool(state: SetupState): boolean {
  return state.divisions.some((d) => d.kind === 'pre-primary' || d.kind === 'primary')
}

export function hasUpperSchool(state: SetupState): boolean {
  return state.divisions.some((d) => d.kind === 'middle' || d.kind === 'senior')
}

export function calcTotalLessons(sections: number, lessonsPerWeek: number): number {
  return sections * lessonsPerWeek
}

export function workingDays(state: SetupState): number {
  return state.weekends.filter((w) => !w).length
}

export function lessonsPerWeekCapacity(state: SetupState): number {
  return state.timetable.lessonsPerDay * workingDays(state)
}

export function gradeWeeklyTotals(state: SetupState): Map<string, number> {
  const totals = new Map<string, number>()
  for (const grade of allGrades(state)) totals.set(grade.id, 0)
  for (const subject of state.subjects) {
    for (const gradeId of subject.gradeIds) {
      totals.set(gradeId, (totals.get(gradeId) ?? 0) + subject.lessonsPerWeek)
    }
  }
  return totals
}

export type PeriodSlot = {
  label: string
  start: string
  end: string
  kind: 'lesson' | 'break' | 'assembly'
}

export function generatePeriods(config: TimetableConfig): PeriodSlot[] {
  const slots: PeriodSlot[] = []
  let cursor = toMinutes(config.dayStart)

  if (config.assemblySlot) {
    slots.push({
      label: 'Assembly',
      start: toTime(cursor),
      end: toTime(cursor + 20),
      kind: 'assembly',
    })
    cursor += 20
  }

  const pending = [...config.breaks]
    .filter((b) => toMinutes(b.end) > toMinutes(b.start))
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))

  const lessons = Math.max(0, Math.min(config.lessonsPerDay, 16))
  const lessonMinutes = Math.max(1, config.lessonMinutes)
  for (let period = 1; period <= lessons; period += 1) {
    while (pending.length > 0 && toMinutes(pending[0].start) < cursor + lessonMinutes) {
      const brk = pending.shift()!
      const start = Math.max(cursor, toMinutes(brk.start))
      const end = start + breakMinutes(brk)
      slots.push({ label: brk.label, start: toTime(start), end: toTime(end), kind: 'break' })
      cursor = end
    }
    slots.push({
      label: `Period ${period}`,
      start: toTime(cursor),
      end: toTime(cursor + lessonMinutes),
      kind: 'lesson',
    })
    cursor += lessonMinutes
  }

  return slots
}

export function computedDayEnd(config: TimetableConfig): string {
  const slots = generatePeriods(config)
  return slots.length ? slots[slots.length - 1].end : config.dayStart
}

function validateYear(state: SetupState): string | null {
  const tt = state.timetable
  if (!ACADEMIC_YEARS.includes(state.yearLabel)) {
    return 'Choose an academic year. Previous years are not available.'
  }
  if (tt.dayStart >= tt.dayEnd) return 'School end time must be after school start time.'
  if (tt.lessonsPerDay < 1) return 'Set at least 1 lesson per day.'
  if (tt.lessonMinutes < 20) return 'Lesson duration should be at least 20 minutes.'
  if (workingDays(state) === 0) return 'Leave at least one working day in the week.'
  const sorted = [...tt.breaks].sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
  for (let i = 0; i < sorted.length; i += 1) {
    const brk = sorted[i]
    if (!brk.label.trim()) return 'Every break needs a name.'
    if (toMinutes(brk.start) >= toMinutes(brk.end)) {
      return `${brk.label}: end time must be after start time.`
    }
    if (brk.start < tt.dayStart || brk.end > tt.dayEnd) {
      return `${brk.label}: must fall within school hours.`
    }
    if (i > 0 && toMinutes(sorted[i - 1].end) > toMinutes(brk.start)) {
      return `${sorted[i - 1].label} and ${brk.label} overlap.`
    }
  }
  if (computedDayEnd(tt) > tt.dayEnd) {
    return `Lessons and breaks run until ${computedDayEnd(tt)}, past school end time.`
  }
  if (state.terms.length === 0) return 'Add at least one term.'
  for (const term of state.terms) {
    if (!term.name.trim()) return 'Every term needs a name.'
    if (!term.start || !term.end) return `${term.name}: set start and end dates.`
    if (term.start > term.end) return `${term.name}: end must be after start.`
  }
  return null
}

function validateCurriculum(state: SetupState): string | null {
  if (state.subjects.length === 0) return 'Attach at least one subject.'
  if (state.subjects.some((s) => !s.name.trim() || !s.code.trim())) {
    return 'Every subject needs a name and code.'
  }
  const codes = state.subjects.map((s) => s.code.trim().toUpperCase())
  if (new Set(codes).size !== codes.length) return 'Subject codes must be unique.'
  for (const s of state.subjects) {
    if (!state.divisions.some((d) => d.id === s.divisionId)) {
      return `${s.code}: link the subject to a division.`
    }
    if (s.gradeIds.length === 0) return `${s.code}: map at least one grade.`
    if (s.lessonsPerWeek < 1) return `${s.code}: set at least 1 lesson per week.`
    for (const p of s.papers) {
      if (!p.code.trim()) return `${s.code}: every paper component needs a code.`
      if (p.gradeIds.length === 0) return `${s.code} ${p.code}: pick applicable grades.`
    }
  }
  return null
}

type SetupContextValue = {
  state: SetupState
  setState: React.Dispatch<React.SetStateAction<SetupState>>
  goNext: () => void
  goBack: () => void
  goTo: (step: number) => void
  resetSetup: () => void
  completeSetup: () => void
  syncWorkload: () => void
  canProceed: boolean
  validationMessage: string | null
}

const SetupContext = createContext<SetupContextValue | null>(null)

function loadState(): SetupState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    return { ...defaultState(), ...JSON.parse(raw) } as SetupState
  } catch {
    return defaultState()
  }
}

export function SetupProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SetupState>(() => loadState())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const validation = useMemo(() => {
    const result = (message: string | null) => ({ ok: message === null, message })
    switch (state.currentStep) {
      case 0:
        if (!state.schoolName.trim()) return result('Enter a school name to continue.')
        if (!state.principalId) return result('Choose the school principal.')
        if (state.divisions.length === 0) {
          return result('Select at least one school division.')
        }
        if (state.divisions.some((d) => d.syllabuses.length === 0)) {
          return result('Every division needs at least one syllabus.')
        }
        return result(null)
      case 1:
        return result(validateYear(state))
      case 2: {
        if (state.divisions.length === 0) return result('Add at least one division.')
        for (const div of state.divisions) {
          if (!div.name.trim()) return result('Every division needs a name.')
          for (const grade of div.grades) {
            for (const section of grade.sections) {
              if (!isValidCapacityCombo(grade.capacityMode, section.capacityMode)) {
                return result(
                  `${grade.name} / ${section.name}: Dynamic grade + Fixed section is not allowed.`,
                )
              }
            }
          }
        }
        return result(null)
      }
      case 3:
        if (state.blocks.some((block) => !block.name.trim())) {
          return result('Every block needs a name.')
        }
        if (
          state.blocks.some((block) => block.buildings.some((b) => !b.name.trim()))
        ) {
          return result('Every building needs a name.')
        }
        return result(null)
      case 4:
        return result(validateCurriculum(state))
      case 5:
        if (state.workload.length === 0) {
          return result('Generate workload assignments first.')
        }
        if (state.subjects.some((s) => s.lessonsPerWeek < 1)) {
          return result('Every subject needs at least 1 hour per week.')
        }
        return result(null)
      case 6:
        if (state.timetable.lessonMinutes < 20) {
          return result('Lesson length should be at least 20 minutes.')
        }
        return result(null)
      default:
        return result(null)
    }
  }, [state])

  const syncWorkload = useCallback(() => {
    setState((prev) => {
      const next = prev.subjects.map((sub) => {
        const existing = prev.workload.find((w) => w.subjectId === sub.id)
        return (
          existing ?? {
            subjectId: sub.id,
            teacherId: sub.leadId,
            hodApproved: false,
            principalApproved: false,
          }
        )
      })
      return { ...prev, workload: next }
    })
  }, [])

  const goNext = useCallback(() => {
    if (!validation.ok) return
    setState((prev) => {
      if (prev.currentStep === 4) {
        const nextWorkload = prev.subjects.map((sub) => {
          const existing = prev.workload.find((w) => w.subjectId === sub.id)
          return (
            existing ?? {
              subjectId: sub.id,
              teacherId: sub.leadId,
              hodApproved: false,
              principalApproved: false,
            }
          )
        })
        return {
          ...prev,
          workload: nextWorkload,
          currentStep: Math.min(prev.currentStep + 1, STEPS.length - 1),
        }
      }
      return {
        ...prev,
        currentStep: Math.min(prev.currentStep + 1, STEPS.length - 1),
      }
    })
  }, [validation.ok])

  const goBack = useCallback(() => {
    setState((prev) => ({
      ...prev,
      currentStep: Math.max(prev.currentStep - 1, 0),
      completed: false,
    }))
  }, [])

  const goTo = useCallback((step: number) => {
    setState((prev) => {
      if (step > prev.currentStep) return prev
      return { ...prev, currentStep: step, completed: false }
    })
  }, [])

  const resetSetup = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    setState(defaultState())
  }, [])

  const completeSetup = useCallback(() => {
    setState((prev) => ({ ...prev, completed: true }))
  }, [])

  const value = useMemo(
    () => ({
      state,
      setState,
      goNext,
      goBack,
      goTo,
      resetSetup,
      completeSetup,
      syncWorkload,
      canProceed: validation.ok,
      validationMessage: validation.message,
    }),
    [
      state,
      goNext,
      goBack,
      goTo,
      resetSetup,
      completeSetup,
      syncWorkload,
      validation.ok,
      validation.message,
    ],
  )

  return <SetupContext.Provider value={value}>{children}</SetupContext.Provider>
}

export function useSetup() {
  const ctx = useContext(SetupContext)
  if (!ctx) throw new Error('useSetup must be used within SetupProvider')
  return ctx
}

export function staffById(id: string): StaffMember | undefined {
  return MOCK_STAFF.find((s) => s.id === id)
}
