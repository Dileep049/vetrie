import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { BellScheduleModel } from '../models/BellSchedule.js'
import { CampusBlockModel } from '../models/CampusBlock.js'
import { DepartmentModel } from '../models/Department.js'
import { DivisionModel } from '../models/Division.js'
import { RoomModel } from '../models/Room.js'
import { SchoolModel } from '../models/School.js'
import { BRAND_NAME } from '../constants/brand.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { SchoolSetupModel } from '../models/SchoolSetup.js'
import { StaffModel } from '../models/Staff.js'
import { StaffDutyModel } from '../models/StaffDuty.js'
import { SubjectModel } from '../models/Subject.js'
import { SubjectWorkloadModel } from '../models/SubjectWorkload.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern } from '../config/redis.js'
import { AppError } from '../utils/response.js'
import { ensureCatalog } from './schoolCatalog.service.js'
import { syncTeachingStaffRoles } from './hrRoleSync.service.js'
import type { SchoolScope } from './base/schoolScope.js'

const uid = (prefix: string) => `${prefix}-${uuidv4().slice(0, 8)}`

async function clearSetupCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/school/setup*'),
    cacheDelPattern('cache:*/school/profile*'),
    cacheDelPattern('cache:*/school/divisions*'),
    cacheDelPattern('cache:*/school/classes*'),
    cacheDelPattern('cache:*/school/blocks*'),
    cacheDelPattern('cache:*/school/rooms*'),
    cacheDelPattern('cache:*/school/departments*'),
    cacheDelPattern('cache:*/academics/*'),
  ])
}

export async function loadSampleSchoolData(
  req: AuthRequest,
  scope: SchoolScope,
  preset: 'cbse' | 'igcse' | 'combined' = 'combined',
) {
  const filter = { schoolId: scope.schoolId, tenantId: scope.tenantId }
  const staff = await StaffModel.find({ ...filter, status: { $in: ['active', 'on_leave'] } }).lean()
  const pickStaff = (idx: number) => staff[idx % staff.length]?.id ?? ''

  // Clear existing setup entities for clean sample load
  await Promise.all([
    DivisionModel.deleteMany(filter),
    AcademicYearModel.deleteMany(filter),
    SchoolClassModel.deleteMany(filter),
    CampusBlockModel.deleteMany(filter),
    RoomModel.deleteMany(filter),
    DepartmentModel.deleteMany(filter),
    SubjectModel.deleteMany(filter),
    SubjectWorkloadModel.deleteMany(filter),
    BellScheduleModel.deleteMany(filter),
    StaffDutyModel.deleteMany(filter),
  ])

  const catalogPreset = preset === 'cbse' ? 'cbse-k12' : preset === 'igcse' ? 'igcse-k12' : 'default'
  await ensureCatalog(scope, catalogPreset, true)

  const school = await SchoolModel.findOne({ id: scope.schoolId }).lean()
  await SchoolModel.updateOne(
    { id: scope.schoolId },
    {
      $set: {
        name: school?.name || `${BRAND_NAME} International Academy`,
        principalId: school?.principalId || pickStaff(0),
        vicePrincipalId: school?.vicePrincipalId || pickStaff(1),
        isSetupCompleted: false,
        updatedAt: new Date().toISOString(),
      },
    },
  )

  const divSyllabuses = (kind: string) => {
    if (preset === 'cbse') return ['CBSE']
    if (preset === 'igcse') return kind === 'senior' ? ['IGCSE', 'IBDP'] : ['IGCSE']
    if (kind === 'pre-primary' || kind === 'primary') return ['CBSE', 'IGCSE']
    if (kind === 'middle') return ['CBSE', 'IGCSE']
    return ['CBSE', 'IGCSE', 'IBDP']
  }

  const divisionsData = [
    { id: uid('div'), kindId: 'dk-pp', kind: 'pre-primary', name: 'Pre-Primary', code: 'PP', order: 0, grades: ['Pre-K', 'K1', 'K2'] },
    { id: uid('div'), kindId: 'dk-py', kind: 'primary', name: 'Primary', code: 'PY', order: 1, grades: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5'] },
    { id: uid('div'), kindId: 'dk-ms', kind: 'middle', name: 'Middle School', code: 'MS', order: 2, grades: ['Grade 6', 'Grade 7', 'Grade 8'] },
    { id: uid('div'), kindId: 'dk-ss', kind: 'senior', name: 'Senior School', code: 'SS', order: 3, grades: ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'], seniorSpan: 'to-12' as const },
  ]

  await DivisionModel.insertMany(
    divisionsData.map((d, idx) =>
      withTimestamps({
        id: d.id,
        ...filter,
        kindId: d.kindId,
        kind: d.kind,
        name: d.name,
        code: d.code,
        syllabuses: divSyllabuses(d.kind),
        ...(d.seniorSpan ? { seniorSpan: d.seniorSpan } : {}),
        leadership: staff.length ? [{ id: uid('lead'), staffId: pickStaff(idx + 1), designation: 'Head of Section' }] : [],
        order: d.order,
        customFields: {},
      }),
    ),
  )

  const yearId = uid('ay')
  const yearLabel = '2026-2027'
  await AcademicYearModel.create(
    withTimestamps({
      id: yearId,
      ...filter,
      label: yearLabel,
      start: '2026-06-01',
      end: '2027-03-31',
      status: 'draft',
      isCurrent: true,
      terms: [
        { id: uid('term'), name: 'Term 1', start: '2026-06-01', end: '2026-09-30' },
        { id: uid('term'), name: 'Term 2', start: '2026-10-12', end: '2026-12-18' },
        { id: uid('term'), name: 'Term 3', start: '2027-01-04', end: '2027-03-31' },
      ],
      holidays: [
        { id: uid('hol'), date: '2026-08-15', name: 'Independence Day', type: 'national' },
        { id: uid('hol'), date: '2026-10-02', name: 'Gandhi Jayanti', type: 'national' },
        { id: uid('hol'), date: '2026-11-09', name: 'Diwali Break', type: 'vacation' },
        { id: uid('hol'), date: '2027-01-26', name: 'Republic Day', type: 'national' },
      ],
      weekends: [false, false, false, false, false, true, true],
      customFields: {},
    }),
  )

  const gradesDocs: Array<Record<string, unknown>> = []
  const gradeIdsByDiv = new Map<string, string[]>()
  const gradeIdByName = new Map<string, string>()

  let teacherCursor = 0
  divisionsData.forEach((div) => {
    const ids: string[] = []
    div.grades.forEach((gName, gi) => {
      const gid = uid('grd')
      ids.push(gid)
      gradeIdByName.set(gName, gid)
      const shortPrefix = gName === 'Pre-K' ? 'PK' : gName.startsWith('K') ? gName : gName.replace('Grade ', '')
      const isSenior = div.kind === 'senior'
      gradesDocs.push(
        withTimestamps({
          id: gid,
          ...filter,
          name: gName,
          gradeLabel: gName,
          academicYear: yearLabel,
          academicYearId: yearId,
          divisionId: div.id,
          capacityMode: isSenior ? 'fixed' : 'fixed',
          capacity: isSenior ? 32 : div.kind === 'pre-primary' ? 24 : 30,
          coordinatorId: pickStaff(teacherCursor),
          order: div.order * 100 + gi,
          status: 'active',
          customFields: {},
          sections: ['A', 'B'].map((letter, si) => {
            const tid = pickStaff(teacherCursor + si + 1)
            return {
              id: uid('sec'),
              name: `${shortPrefix}${letter}`,
              capacityMode: 'fixed',
              capacity: isSenior ? 32 : div.kind === 'pre-primary' ? 24 : 30,
              classTeacherIds: tid ? [tid] : [],
              classTeacherId: tid || undefined,
              customFields: {},
            }
          }),
        }) as unknown as Record<string, unknown>,
      )
      teacherCursor += 2
    })
    gradeIdsByDiv.set(div.id, ids)
  })
  await SchoolClassModel.insertMany(gradesDocs)

  // Campus Blocks, Classrooms & Additional Resources
  const blkA = uid('blk')
  const blkB = uid('blk')
  const bldA = uid('bld')
  const bldB = uid('bld')
  const flrA0 = uid('flr')
  const flrB0 = uid('flr')
  await CampusBlockModel.insertMany([
    withTimestamps({
      id: blkA,
      ...filter,
      name: 'Block A (Junior Wing)',
      divisionId: divisionsData[1].id,
      buildings: [{ id: bldA, name: 'Junior Building', floors: [{ id: flrA0, name: 'Ground floor', level: 0 }] }],
      customFields: {},
    }),
    withTimestamps({
      id: blkB,
      ...filter,
      name: 'Block B (Senior Wing)',
      divisionId: divisionsData[3].id,
      buildings: [{ id: bldB, name: 'Senior Building', floors: [{ id: flrB0, name: 'Ground floor', level: 0 }] }],
      customFields: {},
    }),
  ])

  const roomDocs: Array<Record<string, unknown>> = []
  let rSeq = 1
  for (const g of gradesDocs.slice(0, 8)) {
    const secs = g.sections as Array<{ id: string; name: string; capacity?: number }>
    for (const sec of secs) {
      roomDocs.push(
        withTimestamps({
          id: uid('room'),
          ...filter,
          number: `A-0-${String(rSeq).padStart(2, '0')}`,
          code: `RM-${sec.name}`,
          name: `Room ${sec.name}`,
          kind: 'classroom',
          blockId: blkA,
          buildingId: bldA,
          floorId: flrA0,
          gradeId: g.id as string,
          sectionId: sec.id,
          capacity: sec.capacity ?? 30,
          isSpecial: false,
          customFields: {},
        }) as unknown as Record<string, unknown>,
      )
      rSeq += 1
    }
  }
  const resources = [
    { code: 'MATH-LAB', name: 'Math Lab', kind: 'lab', blockId: blkA, buildingId: bldA, floorId: flrA0 },
    { code: 'PHY-LAB', name: 'Physics Lab', kind: 'lab', blockId: blkB, buildingId: bldB, floorId: flrB0 },
    { code: 'CHEM-LAB', name: 'Chemistry Lab', kind: 'lab', blockId: blkB, buildingId: bldB, floorId: flrB0 },
    { code: 'SWIM-POOL', name: 'Swimming Pool', kind: 'sports', blockId: blkA, buildingId: bldA, floorId: flrA0 },
    { code: 'ICT-LAB', name: 'ICT Lab', kind: 'ict', blockId: blkB, buildingId: bldB, floorId: flrB0 },
  ]
  for (const res of resources) {
    roomDocs.push(
      withTimestamps({
        id: uid('room'),
        ...filter,
        number: res.code,
        code: res.code,
        name: res.name,
        kind: res.kind,
        blockId: res.blockId,
        buildingId: res.buildingId,
        floorId: res.floorId,
        isSpecial: true,
        customFields: {},
      }) as unknown as Record<string, unknown>,
    )
  }
  await RoomModel.insertMany(roomDocs)

  // Departments
  const deptDefs = ['English', 'Mathematics', 'Sciences', 'Humanities', 'Arts & PE']
  const deptDocs = deptDefs.map((name, i) =>
    withTimestamps({
      id: uid('dept'),
      ...filter,
      name,
      hodId: pickStaff(i),
      active: true,
    }),
  )
  await DepartmentModel.insertMany(deptDocs)
  const deptByName = new Map(deptDocs.map((d) => [d.name, d.id]))

  // Subjects
  const igcseGrades910 = [gradeIdByName.get('Grade 9'), gradeIdByName.get('Grade 10')].filter(Boolean) as string[]
  const igcsePapers = (subPrefix: string) => [
    { id: uid('pap'), code: 'Paper 2', name: `${subPrefix} Multiple Choice`, gradeIds: igcseGrades910 },
    { id: uid('pap'), code: 'Paper 4', name: `${subPrefix} Extended Theory`, gradeIds: igcseGrades910 },
    { id: uid('pap'), code: 'Paper 6', name: `${subPrefix} Alternative to Practical`, gradeIds: igcseGrades910 },
  ]

  const subjectSpecs = [
    { div: divisionsData[0], dept: '', name: 'Early Literacy & English', code: 'PPENG', lpw: 6 },
    { div: divisionsData[0], dept: '', name: 'Numeracy & Discovery', code: 'PPNUM', lpw: 5 },
    { div: divisionsData[1], dept: 'English', name: 'Primary English', code: 'PYENG', lpw: 6 },
    { div: divisionsData[1], dept: 'Mathematics', name: 'Primary Mathematics', code: 'PYMTH', lpw: 6 },
    { div: divisionsData[1], dept: 'Sciences', name: 'Environmental Science', code: 'PYEVS', lpw: 4 },
    { div: divisionsData[2], dept: 'English', name: 'Middle School English', code: 'MSENG', lpw: 5 },
    { div: divisionsData[2], dept: 'Mathematics', name: 'Middle School Mathematics', code: 'MSMTH', lpw: 6 },
    { div: divisionsData[2], dept: 'Sciences', name: 'Integrated Science', code: 'MSSCI', lpw: 5 },
    { div: divisionsData[2], dept: 'Humanities', name: 'Social Studies', code: 'MSSST', lpw: 4 },
    { div: divisionsData[3], dept: 'English', name: 'Senior English', code: 'SSENG', lpw: 5 },
    { div: divisionsData[3], dept: 'Mathematics', name: 'Senior Mathematics', code: 'SSMTH', lpw: 6 },
    { div: divisionsData[3], dept: 'Sciences', name: 'Physics', code: 'SSPHY', lpw: 5, papers: preset !== 'cbse' ? igcsePapers('Physics') : [] },
    { div: divisionsData[3], dept: 'Sciences', name: 'Chemistry', code: 'SSCHE', lpw: 5, papers: preset !== 'cbse' ? igcsePapers('Chemistry') : [] },
    { div: divisionsData[3], dept: 'Sciences', name: 'Biology', code: 'SSBIO', lpw: 4, papers: preset !== 'cbse' ? igcsePapers('Biology') : [] },
    { div: divisionsData[3], dept: 'Arts & PE', name: 'Physical Education & Swimming', code: 'SSPE', lpw: 2 },
  ]

  const subjectDocs = subjectSpecs.map((sp, idx) =>
    withTimestamps({
      id: uid('sub'),
      ...filter,
      code: sp.code,
      name: sp.name,
      divisionId: sp.div.id,
      departmentId: sp.dept ? deptByName.get(sp.dept) ?? '' : '',
      syllabus: divSyllabuses(sp.div.kind)[0],
      lessonsPerWeek: sp.lpw,
      gradeLessons: Object.fromEntries((gradeIdsByDiv.get(sp.div.id) ?? []).map((gid) => [gid, sp.lpw])),
      order: idx,
      leadId: pickStaff(idx),
      gradeIds: gradeIdsByDiv.get(sp.div.id) ?? [],
      papers: sp.papers ?? [],
      customFields: {},
    }),
  )
  await SubjectModel.insertMany(subjectDocs)

  // Workload + Split patterns + Additional resources
  const workloadDocs = subjectDocs.map((s, idx) => {
    const t1 = pickStaff(idx)
    const t2 = pickStaff(idx + 1)
    const pattern = s.lessonsPerWeek >= 6 ? 'DDSS' : s.lessonsPerWeek === 5 ? 'DSSSS' : 'SS'
    const resourceRequirements =
      s.code.includes('MTH')
        ? [{ code: 'MATH-LAB', name: 'Math Lab', count: 1 }]
        : s.code === 'SSPHY'
          ? [{ code: 'PHY-LAB', name: 'Physics Lab', count: 2 }]
          : s.code === 'SSCHE'
            ? [{ code: 'CHEM-LAB', name: 'Chemistry Lab', count: 2 }]
            : s.code === 'SSPE'
              ? [{ code: 'SWIM-POOL', name: 'Swimming Pool', count: 1 }]
              : []
    const allocations =
      t1 && t2 && t1 !== t2 && s.lessonsPerWeek >= 5
        ? [
            { id: uid('alloc'), teacherId: t1, lessons: Math.ceil(s.lessonsPerWeek / 2), splitClasses: 'Section A' },
            { id: uid('alloc'), teacherId: t2, lessons: Math.floor(s.lessonsPerWeek / 2), splitClasses: 'Section B' },
          ]
        : t1
          ? [{ id: uid('alloc'), teacherId: t1, lessons: s.lessonsPerWeek }]
          : []
    return withTimestamps({
      id: uid('wl'),
      ...filter,
      subjectId: s.id,
      teacherId: t1,
      hoursPerWeek: s.lessonsPerWeek,
      allocations,
      sectionCountOverrides: {},
      lessonSplitPattern: pattern,
      resourceRequirements,
      hodApproval: null,
      principalApproval: null,
    })
  })
  await SubjectWorkloadModel.insertMany(workloadDocs)

  if (staff.length > 0) {
    await StaffDutyModel.insertMany([
      withTimestamps({ id: uid('duty'), ...filter, staffId: pickStaff(0), dutyType: 'Assembly', dayPattern: 'Mon L1', slotsPerWeek: 1, minutesPerSlot: 20, divisionId: divisionsData[1].id, notes: 'Primary Morning Assembly' }),
      withTimestamps({ id: uid('duty'), ...filter, staffId: pickStaff(1), dutyType: 'Morning Registration', dayPattern: 'Mon–Fri', slotsPerWeek: 5, minutesPerSlot: 15, divisionId: '', notes: 'Homeroom roll call' }),
      withTimestamps({ id: uid('duty'), ...filter, staffId: pickStaff(2), dutyType: 'Lunch Duty', dayPattern: 'Tue, Thu', slotsPerWeek: 2, minutesPerSlot: 30, divisionId: divisionsData[2].id, notes: 'Cafeteria supervision' }),
    ])
  }

  // Bell Schedules
  const defaultTimings = Array.from({ length: 7 }, (_, i) => ({
    dayIndex: i,
    enabled: i < 5,
    dayStart: '08:00',
    dayEnd: '15:10',
  }))
  await BellScheduleModel.insertMany([
    withTimestamps({
      id: uid('bell'),
      ...filter,
      academicYearId: yearId,
      divisionId: '',
      name: 'School Default',
      dayStart: '08:00',
      dayEnd: '15:10',
      lessonsPerDay: 8,
      lessonMinutes: 40,
      breaks: [
        { id: uid('brk'), label: 'Short Break', start: '10:00', end: '10:15' },
        { id: uid('brk'), label: 'Lunch Break', start: '12:15', end: '13:00' },
      ],
      assemblySlot: 'School Assembly',
      assemblyMinutes: 20,
      workingDays: [true, true, true, true, true, false, false],
      dayTimings: defaultTimings,
      clockFormat: '12h',
      assemblyMode: 'division',
      assemblyDayIndex: 0,
      assemblyPeriod: 3,
      displayPreferences: { format: 'horizontal', mode: 'code', showSubject: true, showTeacher: true, showRoom: true, showClass: true, showResource: true },
    }),
    withTimestamps({
      id: uid('bell'),
      ...filter,
      academicYearId: yearId,
      divisionId: divisionsData[1].id,
      name: 'Primary',
      dayStart: '08:00',
      dayEnd: '14:15',
      lessonsPerDay: 7,
      lessonMinutes: 40,
      breaks: [
        { id: uid('brk'), label: 'Morning Break', start: '10:00', end: '10:15' },
        { id: uid('brk'), label: 'Primary Lunch', start: '11:35', end: '12:15' },
      ],
      assemblySlot: 'Primary Assembly',
      assemblyMinutes: 20,
      workingDays: [true, true, true, true, true, false, false],
      dayTimings: defaultTimings.map((d) => ({ ...d, dayEnd: '14:15' })),
      clockFormat: '12h',
      assemblyMode: 'division',
      assemblyDayIndex: 0,
      assemblyPeriod: 3,
    }),
  ])

  // Update setup progress to step 1 (all steps remain open for review/editing)
  await SchoolSetupModel.updateOne(
    { schoolId: scope.schoolId },
    {
      $set: {
        status: 'in_progress',
        currentStepId: 'profile',
        lastCompletedStep: 7,
        stepStatus: {
          profile: 'done',
          year: 'done',
          structure: 'done',
          campus: 'done',
          curriculum: 'done',
          workload: 'done',
          timetable: 'done',
        },
        startedBy: req.user?.sub,
        updatedAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  )

  await syncTeachingStaffRoles(scope)
  await clearSetupCaches()
}

export interface RolloverInput {
  sourceYearId: string
  targetLabel: string
  divisions: Array<{
    divisionId: string
    enabled: boolean
    grades: Array<{
      gradeId: string
      enabled: boolean
      coordinatorId?: string
      sections: Array<{
        sectionId: string
        enabled: boolean
        classTeacherIds?: string[]
      }>
    }>
  }>
  terms?: Array<{ id?: string; name: string; start: string; end: string }>
}

export async function rolloverAcademicYear(scope: SchoolScope, body: RolloverInput) {
  const filter = { schoolId: scope.schoolId, tenantId: scope.tenantId }
  const sourceYear = await AcademicYearModel.findOne({ ...filter, id: body.sourceYearId }).lean()
  if (!sourceYear) throw new AppError(404, 'Source academic year not found')

  const duplicateYear = await AcademicYearModel.findOne({ ...filter, label: body.targetLabel.trim() }).lean()
  if (duplicateYear) throw new AppError(400, `Academic year "${body.targetLabel}" already exists`)

  const newYearId = uid('ay')
  const terms = (body.terms?.length ? body.terms : sourceYear.terms).map((t, i) => ({
    id: uid('term'),
    name: t.name || `Term ${i + 1}`,
    start: t.start,
    end: t.end,
  }))
  const starts = terms.map((t) => t.start).filter(Boolean).sort()
  const ends = terms.map((t) => t.end).filter(Boolean).sort()

  await AcademicYearModel.updateMany({ ...filter, isCurrent: true }, { $set: { isCurrent: false } })
  const createdYear = await AcademicYearModel.create(
    withTimestamps({
      id: newYearId,
      ...filter,
      label: body.targetLabel.trim(),
      start: starts[0] ?? '',
      end: ends[ends.length - 1] ?? '',
      status: 'draft',
      isCurrent: true,
      terms,
      holidays: [],
      weekends: sourceYear.weekends ?? [false, false, false, false, false, true, true],
      customFields: sourceYear.customFields ?? {},
    }),
  )

  const sourceGrades = await SchoolClassModel.find({ ...filter, status: 'active' }).lean()
  const gradeById = new Map(sourceGrades.map((g) => [g.id, g]))
  const clonedGrades: Array<Record<string, unknown>> = []

  for (const divSel of body.divisions) {
    if (!divSel.enabled) continue
    for (const gradeSel of divSel.grades) {
      if (!gradeSel.enabled) continue
      const srcGrade = gradeById.get(gradeSel.gradeId)
      if (!srcGrade) continue

      const secById = new Map((srcGrade.sections ?? []).map((s) => [s.id, s]))
      const nextSections = gradeSel.sections
        .filter((s) => s.enabled)
        .map((secSel) => {
          const srcSec = secById.get(secSel.sectionId)
          if (!srcSec) return null
          const teacherIds = secSel.classTeacherIds ?? srcSec.classTeacherIds ?? (srcSec.classTeacherId ? [srcSec.classTeacherId] : [])
          return {
            id: uid('sec'),
            name: srcSec.name,
            capacityMode: srcSec.capacityMode ?? 'fixed',
            capacity: srcSec.capacity,
            classTeacherIds: teacherIds,
            classTeacherId: teacherIds[0],
            customFields: srcSec.customFields ?? {},
          }
        })
        .filter(Boolean)

      if (!nextSections.length) continue

      clonedGrades.push(
        withTimestamps({
          id: uid('grd'),
          ...filter,
          name: srcGrade.name,
          gradeLabel: srcGrade.gradeLabel,
          academicYear: body.targetLabel.trim(),
          academicYearId: newYearId,
          divisionId: divSel.divisionId,
          capacityMode: srcGrade.capacityMode ?? 'fixed',
          capacity: srcGrade.capacity,
          coordinatorId: gradeSel.coordinatorId ?? srcGrade.coordinatorId ?? '',
          order: srcGrade.order ?? 0,
          sections: nextSections,
          status: 'active',
          customFields: srcGrade.customFields ?? {},
        }) as unknown as Record<string, unknown>,
      )
    }
  }

  // Archive previous year's active classes so new year starts cleanly while preserving history
  await SchoolClassModel.updateMany(
    { ...filter, status: 'active', academicYearId: { $ne: newYearId } },
    { $set: { status: 'archived', updatedAt: new Date().toISOString() } },
  )

  if (clonedGrades.length) {
    await SchoolClassModel.insertMany(clonedGrades)
  }

  await syncTeachingStaffRoles(scope)
  await clearSetupCaches()
  return { academicYear: createdYear.toObject(), clonedGradesCount: clonedGrades.length }
}
