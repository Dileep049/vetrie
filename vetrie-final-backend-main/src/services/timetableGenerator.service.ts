import { Worker } from 'node:worker_threads'
import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { BellScheduleModel, type IBellSchedule } from '../models/BellSchedule.js'
import { ClassSubjectAssignmentModel } from '../models/ClassSubjectAssignment.js'
import { RoomModel } from '../models/Room.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StaffModel } from '../models/Staff.js'
import { StaffDutyModel } from '../models/StaffDuty.js'
import { StudentModel } from '../models/Student.js'
import { SubjectModel } from '../models/Subject.js'
import { SubjectWorkloadModel } from '../models/SubjectWorkload.js'
import { TimetableModel } from '../models/Timetable.js'
import { TimetableAuditLogModel } from '../models/TimetableAuditLog.js'
import {
  TimetableGenerationJobModel,
  type IGenerationQualitySummary,
  type IUnplacedLesson,
} from '../models/TimetableGenerationJob.js'
import { TimetableVersionModel } from '../models/TimetableVersion.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern } from '../config/redis.js'
import { AppError } from '../utils/response.js'
import { computeBellPeriodTimes, deriveWorkingDaysList } from '../utils/timetableHelpers.js'
import { assertRole } from './base/schoolScope.js'
import { TIMETABLE_MANAGE_ROLES, validateSlotPlacement } from './timetable.service.js'
import type {
  SolverConfig,
  SolverDutySnapshot,
  SolverInputSnapshot,
  SolverRequirementSnapshot,
  SolverRoomSnapshot,
} from '../workers/timetableSolver.worker.js'

export interface DirectSubjectDemandInput {
  class: string
  section: string
  subject: string
  weeklyPeriods: number
  teacherId?: string
  roomId?: string
}

export interface TargetSectionInput {
  class: string
  section: string
}

export interface ReadinessIssue {
  code: string
  entityType: string
  entityName: string
  message: string
  suggestedFix: string
}

export interface ReadinessReport {
  status: 'ready' | 'ready_with_warnings' | 'blocked'
  academicYearId: string
  blockers: ReadinessIssue[]
  warnings: ReadinessIssue[]
}

const activeWorkers = new Map<string, Worker>()

function str(v: unknown): string {
  return v === undefined || v === null ? '' : String(v).trim()
}

function createSolverWorker(workerData: SolverInputSnapshot): Worker {
  const isTsRuntime = import.meta.url.endsWith('.ts')
  const workerUrl = new URL(
    isTsRuntime ? '../workers/timetableSolver.worker.ts' : '../workers/timetableSolver.worker.js',
    import.meta.url,
  )
  return new Worker(workerUrl, {
    workerData,
    ...(isTsRuntime ? { execArgv: ['--import', 'tsx'] } : {}),
  })
}

async function buildReadinessAndSnapshot(
  req: AuthRequest,
  options: {
    academicYearId?: string
    divisionId?: string
    sourceVersionId?: string
    targetSections?: TargetSectionInput[]
    directDemands?: DirectSubjectDemandInput[]
    autoFillRemaining?: boolean
    config: SolverConfig
  },
): Promise<{
  report: ReadinessReport
  snapshot: SolverInputSnapshot | null
  yearLabel: string
  yearStart?: string
  yearEnd?: string
  tenantId: string
  schoolId: string
}> {
  const scope = resolveSchoolScope(req)
  const tenantFilter = buildTenantFilter(req)
  if (!scope.schoolId) {
    throw new AppError(400, 'School scope is required', 'SCHOOL_REQUIRED')
  }

  const blockers: ReadinessIssue[] = []
  const warnings: ReadinessIssue[] = []

  // 1. Academic Year check
  const year = options.academicYearId
    ? await AcademicYearModel.findOne({ ...tenantFilter, id: options.academicYearId }).lean()
    : (await AcademicYearModel.findOne({ ...tenantFilter, isCurrent: true }).lean()) ??
      (await AcademicYearModel.findOne({ ...tenantFilter, status: 'active' }).sort({ createdAt: -1 }).lean())

  if (!year) {
    blockers.push({
      code: 'MISSING_ACADEMIC_YEAR',
      entityType: 'academic_year',
      entityName: 'Academic Year',
      message: 'No active Academic Year found for this school.',
      suggestedFix: 'Create and activate an Academic Year in Setup → Academic Year.',
    })
    return {
      report: { status: 'blocked', academicYearId: '', blockers, warnings },
      snapshot: null,
      yearLabel: '',
      tenantId: scope.tenantId || '',
      schoolId: scope.schoolId,
    }
  }

  // 2. Bell Schedule check
  const bellSchedules = await BellScheduleModel.find({
    ...tenantFilter,
    academicYearId: year.id,
  }).lean()
  const bell: IBellSchedule | null =
    (options.divisionId ? bellSchedules.find((b) => b.divisionId === options.divisionId) : undefined) ??
    bellSchedules.find((b) => !b.divisionId) ??
    bellSchedules[0] ??
    null

  const workingDays = deriveWorkingDaysList(bell, year.weekends)
  const lessonsPerDay = bell?.lessonsPerDay ?? 0

  if (!bell || lessonsPerDay <= 0 || workingDays.length === 0) {
    blockers.push({
      code: 'MISSING_BELL_SCHEDULE',
      entityType: 'bell_schedule',
      entityName: 'Bell Schedule',
      message: 'No valid Bell Schedule with working days and lessons/day configured for this Academic Year.',
      suggestedFix: 'Configure working days and lessons per day in Settings → Academic Setup → Bell Schedule.',
    })
  }

  // Load setup & class data in parallel
  const [classes, subjects, workloads, assignments, staffList, rooms, duties, students] =
    await Promise.all([
      SchoolClassModel.find({
        ...tenantFilter,
        status: 'active',
        ...(options.divisionId ? { divisionId: options.divisionId } : {}),
      }).lean(),
      SubjectModel.find(tenantFilter).lean(),
      SubjectWorkloadModel.find(tenantFilter).lean(),
      ClassSubjectAssignmentModel.find(tenantFilter).lean(),
      StaffModel.find({ ...tenantFilter, status: 'active' }).lean(),
      RoomModel.find(tenantFilter).lean(),
      StaffDutyModel.find(tenantFilter).lean(),
      StudentModel.find({ ...tenantFilter, status: 'active' }).select('class section').lean(),
    ])

  const activeSections: Array<{
    classId: string
    sectionId: string
    className: string
    sectionName: string
    divisionId?: string
    sectionSize: number
  }> = []

  const studentCounts = new Map<string, number>()
  for (const stu of students) {
    const k = `${stu.class}::${stu.section}`
    studentCounts.set(k, (studentCounts.get(k) ?? 0) + 1)
  }

  for (const cls of classes) {
    const className = cls.gradeLabel || cls.name
    for (const sec of cls.sections || []) {
      const enrolled = studentCounts.get(`${className}::${sec.name}`) ?? 0
      const sectionSize = Math.max(enrolled, sec.capacity ?? cls.capacity ?? 0)
      activeSections.push({
        classId: cls.id,
        sectionId: sec.id,
        className,
        sectionName: sec.name,
        divisionId: cls.divisionId,
        sectionSize,
      })
    }
  }

  if (activeSections.length === 0) {
    blockers.push({
      code: 'NO_ACTIVE_SECTIONS',
      entityType: 'school_class',
      entityName: 'Classes & Sections',
      message: 'No active classes or sections found.',
      suggestedFix: 'Create grades and sections in Setup → Structure or Classes.',
    })
  }

  const weeklyBellCapacity = workingDays.length * Math.max(0, lessonsPerDay)
  const workloadBySubjectId = new Map(workloads.map((w) => [w.subjectId, w]))
  const staffById = new Map(staffList.map((s) => [s.id, s]))

  // Map ClassSubjectAssignment by classId::sectionId::subjectLower
  const assignmentLookup = new Map<string, (typeof assignments)[number]>()
  for (const a of assignments) {
    assignmentLookup.set(`${a.classId}::${a.sectionId}::${a.subject.trim().toLowerCase()}`, a)
  }

  // Build subject-teacher requirements per section
  let requirements: SolverRequirementSnapshot[] = []
  const teacherTotalLessons = new Map<string, number>()
  const sectionLessonCounts = new Map<string, number>()

  // Group sections by gradeId for allocation distribution
  const sectionsByGrade = new Map<string, typeof activeSections>()
  for (const sec of activeSections) {
    const arr = sectionsByGrade.get(sec.classId) ?? []
    arr.push(sec)
    sectionsByGrade.set(sec.classId, arr)
  }

  const directDemands = Array.isArray(options.directDemands) ? options.directDemands : []
  const targetSectionKeys = new Set(
    (Array.isArray(options.targetSections) ? options.targetSections : []).map(
      (t) => `${str(t.class).toLowerCase()}::${str(t.section).toLowerCase()}`,
    ),
  )
  const sectionsWithDirectDemands = new Set(
    directDemands.map((d) => `${str(d.class).toLowerCase()}::${str(d.section).toLowerCase()}`),
  )

  for (const sec of activeSections) {
    const secKey = `${sec.classId}::${sec.sectionId}`
    const secLabelKey = `${sec.className.toLowerCase()}::${sec.sectionName.toLowerCase()}`
    const overriddenByDirect = sectionsWithDirectDemands.has(secLabelKey)
    const gradeSubjects = overriddenByDirect ? [] : subjects.filter((s) => s.gradeIds.includes(sec.classId))
    const gradeSectionList = sectionsByGrade.get(sec.classId) ?? [sec]
    const secIdxInGrade = gradeSectionList.findIndex((x) => x.sectionId === sec.sectionId)
    const coveredSubjectNames = new Set<string>()

    const resolveTeacherForSubject = (sub: (typeof gradeSubjects)[number], fallbackLabel?: string) => {
      const wl = workloadBySubjectId.get(sub.id)
      const directAssign =
        assignmentLookup.get(`${sec.classId}::${sec.sectionId}::${sub.name.trim().toLowerCase()}`) ??
        assignmentLookup.get(`${sec.classId}::${sec.sectionId}::${sub.code.trim().toLowerCase()}`) ??
        (fallbackLabel
          ? assignmentLookup.get(`${sec.classId}::${sec.sectionId}::${fallbackLabel.trim().toLowerCase()}`)
          : undefined)

      let teacherId = directAssign?.teacherId || ''
      let teacherName = directAssign?.teacherName || ''

      if (!teacherId && wl?.allocations?.length) {
        const gradeAllocs = wl.allocations.filter(
          (a) => (a.gradeId === sec.classId || !a.gradeId) && Boolean(a.teacherId),
        )
        const exactSectionMatch = gradeAllocs.find(
          (a) =>
            (a.sectionId && a.sectionId === sec.sectionId) ||
            (a.sectionName && a.sectionName.trim().toUpperCase() === sec.sectionName.trim().toUpperCase()),
        )
        const splitMatch = gradeAllocs.find(
          (a) =>
            a.splitClasses &&
            a.splitClasses
              .toUpperCase()
              .split(/[\s,/]+/)
              .includes(sec.sectionName.toUpperCase()),
        )
        const picked =
          exactSectionMatch ??
          splitMatch ??
          (gradeAllocs.length > 0 ? gradeAllocs[secIdxInGrade % gradeAllocs.length] : undefined)
        if (picked?.teacherId) teacherId = picked.teacherId
      }
      if (!teacherId) teacherId = wl?.teacherId || sub.leadId || ''

      const st = teacherId ? staffById.get(teacherId) : undefined
      if (st && !teacherName) teacherName = `${st.firstName} ${st.lastName || ''}`.trim()

      return { wl, teacherId, teacherName }
    }

    const collectRoomsForWorkload = (wl: ReturnType<typeof workloadBySubjectId.get>, subjectLabel: string) => {
      const reqRoomIds = (wl?.resourceRequirements ?? [])
        .map((r) => r.roomId)
        .filter((x): x is string => Boolean(x))
      const reqRoomCodes = (wl?.resourceRequirements ?? [])
        .map((r) => r.code)
        .filter(Boolean)

      if (reqRoomIds.length > 0 || reqRoomCodes.length > 0) {
        const hasMatch = rooms.some(
          (r) =>
            reqRoomIds.includes(r.id) ||
            (r.code ? reqRoomCodes.includes(r.code.toUpperCase()) : false),
        )
        if (!hasMatch) {
          blockers.push({
            code: 'MISSING_SPECIAL_ROOM',
            entityType: 'room',
            entityName: `${subjectLabel} (${reqRoomCodes.join(', ') || 'Special Room'})`,
            message: `${subjectLabel} requires a special room/resource (${reqRoomCodes.join(', ')}), but no matching room exists in Campus.`,
            suggestedFix: 'Add the required special room in Setup → Campus → Rooms or update resource requirements.',
          })
        }
      }

      return { reqRoomIds, reqRoomCodes }
    }

    // Separate compulsory/ungrouped subjects from grouped optional buckets so each Option Group
    // counts once per week (e.g. Second Language [Hindi, French, Sanskrit] — 5 lessons/week).
    const optionalBuckets = new Map<string, { groupName: string; subjects: typeof gradeSubjects }>()
    const singleSubjects: typeof gradeSubjects = []

    for (const sub of gradeSubjects) {
      const groupName = str((sub as { optionGroup?: string }).optionGroup)
      const isGroupedOptional = (sub as { requirementType?: string }).requirementType === 'optional' && Boolean(groupName)
      if (isGroupedOptional) {
        const key = groupName.toLowerCase()
        const bucket = optionalBuckets.get(key) ?? { groupName, subjects: [] }
        bucket.subjects.push(sub)
        optionalBuckets.set(key, bucket)
      } else {
        singleSubjects.push(sub)
      }
    }

    for (const sub of singleSubjects) {
      const { wl, teacherId, teacherName } = resolveTeacherForSubject(sub)
      const gradeLessons = (sub.gradeLessons ?? {}) as Record<string, number>
      const lpw =
        gradeLessons[sec.classId] !== undefined
          ? Number(gradeLessons[sec.classId])
          : wl?.hoursPerWeek || sub.lessonsPerWeek || 0
      if (lpw <= 0) continue

      coveredSubjectNames.add(sub.name.trim().toLowerCase())
      coveredSubjectNames.add(sub.code.trim().toLowerCase())

      if (!teacherId) {
        blockers.push({
          code: 'UNASSIGNED_TEACHER',
          entityType: 'subject_workload',
          entityName: `${sec.className}-${sec.sectionName} · ${sub.name}`,
          message: `No teacher assigned for ${sub.name} in ${sec.className}-${sec.sectionName}.`,
          suggestedFix: 'Assign a teacher in Setup → Staff Workload or Classes → Subject Teachers.',
        })
      } else {
        teacherTotalLessons.set(teacherId, (teacherTotalLessons.get(teacherId) ?? 0) + lpw)
      }

      sectionLessonCounts.set(secKey, (sectionLessonCounts.get(secKey) ?? 0) + lpw)
      const { reqRoomIds, reqRoomCodes } = collectRoomsForWorkload(wl, sub.name)

      requirements.push({
        classId: sec.classId,
        sectionId: sec.sectionId,
        className: sec.className,
        sectionName: sec.sectionName,
        sectionSize: sec.sectionSize,
        subjectId: sub.id,
        subjectName: sub.name,
        teacherId,
        teacherName: teacherName || 'Teacher',
        lessonsPerWeek: lpw,
        lessonSplitPattern: wl?.lessonSplitPattern || '',
        requiredRoomIds: reqRoomIds,
        requiredRoomCodes: reqRoomCodes,
      })
    }

    for (const bucket of optionalBuckets.values()) {
      const bucketLabel = `${bucket.groupName} [${bucket.subjects.map((s) => s.name).join(', ')}]`
      let bucketLpw = 0
      let chosenTeacherId = ''
      let chosenTeacherName = ''
      let primaryWl: ReturnType<typeof workloadBySubjectId.get>
      let primarySub = bucket.subjects[0]

      for (const sub of bucket.subjects) {
        coveredSubjectNames.add(sub.name.trim().toLowerCase())
        coveredSubjectNames.add(sub.code.trim().toLowerCase())
        const { wl, teacherId, teacherName } = resolveTeacherForSubject(sub, bucketLabel)
        const gradeLessons = (sub.gradeLessons ?? {}) as Record<string, number>
        const lpw =
          gradeLessons[sec.classId] !== undefined
            ? Number(gradeLessons[sec.classId])
            : wl?.hoursPerWeek || sub.lessonsPerWeek || 0
        if (lpw > bucketLpw) {
          bucketLpw = lpw
          primarySub = sub
        }
        if (!chosenTeacherId && teacherId) {
          chosenTeacherId = teacherId
          chosenTeacherName = teacherName
          primaryWl = wl
        }
      }
      coveredSubjectNames.add(bucketLabel.trim().toLowerCase())
      if (bucketLpw <= 0) continue

      if (!chosenTeacherId) {
        blockers.push({
          code: 'UNASSIGNED_TEACHER',
          entityType: 'subject_workload',
          entityName: `${sec.className}-${sec.sectionName} · ${bucketLabel}`,
          message: `No teacher assigned for optional group ${bucketLabel} in ${sec.className}-${sec.sectionName}.`,
          suggestedFix: 'Assign a teacher in Setup → Staff Workload or Classes → Subject Teachers.',
        })
      } else {
        teacherTotalLessons.set(chosenTeacherId, (teacherTotalLessons.get(chosenTeacherId) ?? 0) + bucketLpw)
      }

      sectionLessonCounts.set(secKey, (sectionLessonCounts.get(secKey) ?? 0) + bucketLpw)
      const { reqRoomIds, reqRoomCodes } = collectRoomsForWorkload(primaryWl, bucketLabel)

      requirements.push({
        classId: sec.classId,
        sectionId: sec.sectionId,
        className: sec.className,
        sectionName: sec.sectionName,
        sectionSize: sec.sectionSize,
        subjectId: primarySub.id,
        subjectName: bucketLabel,
        teacherId: chosenTeacherId,
        teacherName: chosenTeacherName || 'Teacher',
        lessonsPerWeek: bucketLpw,
        lessonSplitPattern: primaryWl?.lessonSplitPattern || '',
        requiredRoomIds: reqRoomIds,
        requiredRoomCodes: reqRoomCodes,
      })
    }

    // Also include standalone ClassSubjectAssignment records not covered by SubjectModel
    if (!overriddenByDirect) {
      for (const a of assignments) {
        if (a.classId !== sec.classId || a.sectionId !== sec.sectionId) continue
        const key = a.subject.trim().toLowerCase()
        if (coveredSubjectNames.has(key)) continue
        const matchedSub = subjects.find(
          (s) => s.name.trim().toLowerCase() === key || s.code.trim().toLowerCase() === key,
        )
        const wl = matchedSub ? workloadBySubjectId.get(matchedSub.id) : undefined
        const lpw = matchedSub?.lessonsPerWeek || wl?.hoursPerWeek || 1

        sectionLessonCounts.set(secKey, (sectionLessonCounts.get(secKey) ?? 0) + lpw)
        teacherTotalLessons.set(a.teacherId, (teacherTotalLessons.get(a.teacherId) ?? 0) + lpw)
        requirements.push({
          classId: sec.classId,
          sectionId: sec.sectionId,
          className: sec.className,
          sectionName: sec.sectionName,
          sectionSize: sec.sectionSize,
          subjectId: matchedSub?.id,
          subjectName: a.subject,
          teacherId: a.teacherId,
          teacherName: a.teacherName,
          lessonsPerWeek: lpw,
          lessonSplitPattern: wl?.lessonSplitPattern || '',
        })
      }
    }
  }

  // Merge Direct Subject & Period Setup rows from Step 2 (with optional teacher/room auto-assignment)
  const dutySlotsByTeacher = new Map<string, number>()
  const dutiesByTeacher: Record<string, SolverDutySnapshot[]> = {}
  for (const d of duties) {
    dutySlotsByTeacher.set(d.staffId, (dutySlotsByTeacher.get(d.staffId) ?? 0) + (d.slotsPerWeek || 0))
    const list = dutiesByTeacher[d.staffId] ?? []
    list.push({
      dutyType: d.dutyType,
      dayPattern: d.dayPattern,
      slotsPerWeek: d.slotsPerWeek,
      notes: d.notes,
    })
    dutiesByTeacher[d.staffId] = list
  }

  const teachingStaffPool = (() => {
    const academic = staffList.filter((s) => s.staffCategory === 'academic' || !s.staffCategory)
    return academic.length > 0 ? academic : staffList
  })()

  const pickLeastLoadedTeacher = (additionalLessons: number, preferredSubj?: string) => {
    if (teachingStaffPool.length === 0) return null
    const subjLower = (preferredSubj || '').trim().toLowerCase()
    const matchedSub = subjects.find(
      (s) => s.name.trim().toLowerCase() === subjLower || s.code.trim().toLowerCase() === subjLower,
    )
    const preferredIds = new Set<string>()
    if (matchedSub?.leadId) preferredIds.add(matchedSub.leadId)
    for (const a of assignments) {
      if (a.subject.trim().toLowerCase() === subjLower && a.teacherId) preferredIds.add(a.teacherId)
    }

    const sorted = [...teachingStaffPool].sort((a, b) => {
      const loadA = (teacherTotalLessons.get(a.id) ?? 0) + (dutySlotsByTeacher.get(a.id) ?? 0)
      const loadB = (teacherTotalLessons.get(b.id) ?? 0) + (dutySlotsByTeacher.get(b.id) ?? 0)
      const capA = weeklyBellCapacity > 0 && loadA + additionalLessons <= weeklyBellCapacity ? 0 : 1
      const capB = weeklyBellCapacity > 0 && loadB + additionalLessons <= weeklyBellCapacity ? 0 : 1
      if (capA !== capB) return capA - capB
      const prefA = preferredIds.has(a.id) ? 0 : 1
      const prefB = preferredIds.has(b.id) ? 0 : 1
      if (loadA === loadB && prefA !== prefB) return prefA - prefB
      return loadA - loadB
    })
    return sorted[0] ?? null
  }

  for (const rawDemand of directDemands) {
    const className = str(rawDemand.class)
    const sectionName = str(rawDemand.section)
    const subjectName = str(rawDemand.subject)
    const weeklyPeriods = Math.max(0, Math.min(Number(rawDemand.weeklyPeriods) || 0, 20))
    if (!className || !sectionName || !subjectName || weeklyPeriods <= 0) continue

    const sec = activeSections.find(
      (s) =>
        s.className.toLowerCase() === className.toLowerCase() &&
        s.sectionName.toLowerCase() === sectionName.toLowerCase(),
    )
    if (!sec) continue
    const secKey = `${sec.classId}::${sec.sectionId}`

    let teacherId = str(rawDemand.teacherId)
    let teacherName = ''
    if (teacherId) {
      const st = staffById.get(teacherId)
      if (st) teacherName = `${st.firstName} ${st.lastName || ''}`.trim()
      else teacherId = ''
    }
    if (!teacherId) {
      const chosen = pickLeastLoadedTeacher(weeklyPeriods, subjectName)
      if (chosen) {
        teacherId = chosen.id
        teacherName = `${chosen.firstName} ${chosen.lastName || ''}`.trim()
      }
    }

    if (!teacherId) {
      blockers.push({
        code: 'UNASSIGNED_TEACHER',
        entityType: 'subject_workload',
        entityName: `${sec.className}-${sec.sectionName} · ${subjectName}`,
        message: `No active teacher available to assign for ${subjectName} in ${sec.className}-${sec.sectionName}.`,
        suggestedFix: 'Add active teaching staff under Staff or select a teacher explicitly.',
      })
      continue
    }

    const matchedSub = subjects.find(
      (s) =>
        s.name.trim().toLowerCase() === subjectName.toLowerCase() ||
        s.code.trim().toLowerCase() === subjectName.toLowerCase(),
    )
    const preferredRoomId = str(rawDemand.roomId) || undefined

    const existingIdx = requirements.findIndex(
      (r) =>
        r.classId === sec.classId &&
        r.sectionId === sec.sectionId &&
        r.subjectName.trim().toLowerCase() === subjectName.toLowerCase(),
    )
    if (existingIdx >= 0) {
      requirements[existingIdx].lessonsPerWeek += weeklyPeriods
      if (preferredRoomId) requirements[existingIdx].preferredRoomId = preferredRoomId
    } else {
      requirements.push({
        classId: sec.classId,
        sectionId: sec.sectionId,
        className: sec.className,
        sectionName: sec.sectionName,
        sectionSize: sec.sectionSize,
        subjectId: matchedSub?.id,
        subjectName: matchedSub?.name || subjectName,
        teacherId,
        teacherName: teacherName || 'Teacher',
        lessonsPerWeek: weeklyPeriods,
        preferredRoomId,
      })
    }

    sectionLessonCounts.set(secKey, (sectionLessonCounts.get(secKey) ?? 0) + weeklyPeriods)
    teacherTotalLessons.set(teacherId, (teacherTotalLessons.get(teacherId) ?? 0) + weeklyPeriods)
  }

  // Account for locked slots in source version before auto-filling remaining empty slots
  const lockedSlots =
    options.config.keepLockedSlots && options.sourceVersionId
      ? await TimetableModel.find({
          ...tenantFilter,
          timetableVersionId: options.sourceVersionId,
          isLocked: true,
        }).lean()
      : []

  if (options.autoFillRemaining && weeklyBellCapacity > 0) {
    const lockedCountBySection = new Map<string, number>()
    for (const ls of lockedSlots) {
      const matchSec = activeSections.find(
        (s) =>
          (ls.classId && ls.sectionId && ls.classId === s.classId && ls.sectionId === s.sectionId) ||
          (s.className === ls.class && s.sectionName === ls.section),
      )
      if (matchSec) {
        const k = `${matchSec.classId}::${matchSec.sectionId}`
        lockedCountBySection.set(k, (lockedCountBySection.get(k) ?? 0) + 1)
      }
    }

    const fallbackSubjectNames = ['Mathematics', 'Science', 'English', 'Social Studies', 'Computer Science']
    const sectionsToFill = activeSections.filter((sec) => {
      if (targetSectionKeys.size === 0) return true
      return targetSectionKeys.has(`${sec.className.toLowerCase()}::${sec.sectionName.toLowerCase()}`)
    })

    for (const sec of sectionsToFill) {
      const secKey = `${sec.classId}::${sec.sectionId}`
      const plannedForSec = requirements.filter(
        (r) => r.classId === sec.classId && r.sectionId === sec.sectionId,
      )
      const plannedCount = sectionLessonCounts.get(secKey) ?? 0
      const effectiveCount = Math.max(plannedCount, lockedCountBySection.get(secKey) ?? 0)
      let remaining = Math.max(0, weeklyBellCapacity - effectiveCount)
      if (remaining === 0) continue

      const candidateSubjects = (() => {
        const fromPlanned = plannedForSec.map((r) => r.subjectName)
        if (fromPlanned.length > 0) return [...new Set(fromPlanned)]
        const fromCatalog = subjects.map((s) => s.name).filter(Boolean)
        return fromCatalog.length > 0 ? [...new Set(fromCatalog)] : fallbackSubjectNames
      })()

      const countsBySubject = new Map<string, number>()
      let guard = 0
      while (remaining > 0 && guard < 100) {
        const subjName = candidateSubjects[guard % candidateSubjects.length]
        guard += 1
        const chosen = pickLeastLoadedTeacher(1, subjName)
        if (!chosen) break
        const currentTeacherLoad =
          (teacherTotalLessons.get(chosen.id) ?? 0) + (dutySlotsByTeacher.get(chosen.id) ?? 0)
        if (currentTeacherLoad >= weeklyBellCapacity) break

        teacherTotalLessons.set(chosen.id, (teacherTotalLessons.get(chosen.id) ?? 0) + 1)
        const key = `${subjName}::${chosen.id}`
        countsBySubject.set(key, (countsBySubject.get(key) ?? 0) + 1)
        sectionLessonCounts.set(secKey, (sectionLessonCounts.get(secKey) ?? 0) + 1)
        remaining -= 1
      }

      for (const [key, count] of countsBySubject.entries()) {
        const [subjName, tId] = key.split('::')
        const st = staffById.get(tId)
        const matchedSub = subjects.find(
          (s) => s.name.trim().toLowerCase() === subjName.toLowerCase(),
        )
        const existingIdx = requirements.findIndex(
          (r) =>
            r.classId === sec.classId &&
            r.sectionId === sec.sectionId &&
            r.subjectName.trim().toLowerCase() === subjName.toLowerCase() &&
            r.teacherId === tId,
        )
        if (existingIdx >= 0) {
          requirements[existingIdx].lessonsPerWeek += count
        } else {
          requirements.push({
            classId: sec.classId,
            sectionId: sec.sectionId,
            className: sec.className,
            sectionName: sec.sectionName,
            sectionSize: sec.sectionSize,
            subjectId: matchedSub?.id,
            subjectName: subjName,
            teacherId: tId,
            teacherName: st ? `${st.firstName} ${st.lastName || ''}`.trim() : 'Teacher',
            lessonsPerWeek: count,
          })
        }
      }
    }
  }

  // 3. Class/Section Capacity vs Bell Capacity check
  for (const sec of activeSections) {
    const secKey = `${sec.classId}::${sec.sectionId}`
    const totalReqForSec = sectionLessonCounts.get(secKey) ?? 0
    if (totalReqForSec === 0) {
      warnings.push({
        code: 'NO_SUBJECT_DEMAND',
        entityType: 'section',
        entityName: `${sec.className}-${sec.sectionName}`,
        message: `${sec.className}-${sec.sectionName} has 0 weekly subject lessons configured.`,
        suggestedFix: 'Map subjects to this grade in Setup → Curriculum or use Direct Subject & Period Setup in Step 2.',
      })
    } else if (weeklyBellCapacity > 0 && totalReqForSec > weeklyBellCapacity) {
      blockers.push({
        code: 'SECTION_OVER_DEMAND',
        entityType: 'section',
        entityName: `${sec.className}-${sec.sectionName}`,
        message: `${sec.className}-${sec.sectionName} requires ${totalReqForSec} lessons/week, exceeding ${weeklyBellCapacity} available bell slots.`,
        suggestedFix: 'Reduce subject lessons/week or increase working days / lessons per day.',
      })
    }
  }

  // 4. Teacher Overload Check (Teaching lessons + StaffDuty slots)
  for (const [tid, teachingLessons] of teacherTotalLessons.entries()) {
    const st = staffById.get(tid)
    const tName = st ? `${st.firstName} ${st.lastName || ''}`.trim() : tid
    const dSlots = dutySlotsByTeacher.get(tid) ?? 0
    const totalLoad = teachingLessons + dSlots
    if (weeklyBellCapacity > 0 && totalLoad > weeklyBellCapacity) {
      blockers.push({
        code: 'TEACHER_OVERLOADED',
        entityType: 'staff',
        entityName: tName,
        message: `${tName} is assigned ${teachingLessons} lessons + ${dSlots} duty slots (${totalLoad}/wk), exceeding ${weeklyBellCapacity} weekly slots.`,
        suggestedFix: 'Reassign subjects or duties to other faculty in Setup → Staff Workload.',
      })
    } else if (weeklyBellCapacity > 0 && totalLoad > weeklyBellCapacity * 0.85) {
      warnings.push({
        code: 'TEACHER_HIGH_LOAD',
        entityType: 'staff',
        entityName: tName,
        message: `${tName} is scheduled at high utilization (${totalLoad} / ${weeklyBellCapacity} weekly slots).`,
        suggestedFix: 'Consider balancing workload if substitution cover availability is needed.',
      })
    }
  }

  // 5. Room Availability Check
  if (rooms.length === 0) {
    warnings.push({
      code: 'NO_ROOMS_CONFIGURED',
      entityType: 'room',
      entityName: 'Campus Rooms',
      message: 'No rooms are configured in Campus; generated slots will have no room assigned.',
      suggestedFix: 'Add classrooms and labs in Setup → Campus → Rooms.',
    })
  } else if (rooms.length < activeSections.length) {
    warnings.push({
      code: 'INSUFFICIENT_ROOMS',
      entityType: 'room',
      entityName: 'Campus Rooms',
      message: `Only ${rooms.length} room(s) configured for ${activeSections.length} concurrent sections.`,
      suggestedFix: 'Add additional classrooms in Setup → Campus → Rooms to avoid room shortages.',
    })
  }

  for (const rm of rooms) {
    if (rm.gradeId && rm.sectionId && typeof rm.capacity === 'number' && rm.capacity > 0) {
      const sec = activeSections.find((s) => s.classId === rm.gradeId && s.sectionId === rm.sectionId)
      if (sec && sec.sectionSize > rm.capacity) {
        blockers.push({
          code: 'ROOM_CAPACITY_TOO_SMALL',
          entityType: 'room',
          entityName: `${rm.number}${rm.name ? ` · ${rm.name}` : ''}`,
          message: `Pinned room capacity (${rm.capacity}) is smaller than ${sec.className}-${sec.sectionName} size (${sec.sectionSize}).`,
          suggestedFix: 'Increase room capacity or assign a larger room.',
        })
      }
    }
  }

  const status: ReadinessReport['status'] =
    blockers.length > 0 ? 'blocked' : warnings.length > 0 ? 'ready_with_warnings' : 'ready'

  const report: ReadinessReport = {
    status,
    academicYearId: year.id,
    blockers,
    warnings,
  }

  if (status === 'blocked') {
    return {
      report,
      snapshot: null,
      yearLabel: year.label,
      yearStart: year.start,
      yearEnd: year.end,
      tenantId: scope.tenantId || year.tenantId || '',
      schoolId: scope.schoolId,
    }
  }

  const roomSnapshots: SolverRoomSnapshot[] = rooms.map((r) => ({
    id: r.id,
    label: r.name ? `${r.number} · ${r.name}` : r.number,
    kind: r.kind,
    code: r.code,
    isSpecial: Boolean(r.isSpecial),
    capacity: r.capacity,
    gradeId: r.gradeId,
    sectionId: r.sectionId,
  }))

  const snapshot: SolverInputSnapshot = {
    workingDays,
    lessonsPerDay,
    periodTimes: computeBellPeriodTimes(bell),
    bellSchedule: bell
      ? {
          dayStart: bell.dayStart,
          dayEnd: bell.dayEnd,
          lessonsPerDay: bell.lessonsPerDay,
          lessonMinutes: bell.lessonMinutes,
          breaks: bell.breaks,
          assemblySlot: bell.assemblySlot,
          assemblyMinutes: bell.assemblyMinutes,
          assemblyPeriod: bell.assemblyPeriod,
          workingDays: bell.workingDays,
          dayTimings: bell.dayTimings,
        }
      : null,
    rooms: roomSnapshots,
    dutiesByTeacher,
    lockedSlots: lockedSlots.map((ls) => ({
      classId: ls.classId,
      sectionId: ls.sectionId,
      class: ls.class,
      section: ls.section,
      dayOfWeek: ls.dayOfWeek,
      period: ls.period,
      startTime: ls.startTime,
      endTime: ls.endTime,
      subjectId: ls.subjectId,
      subject: ls.subject,
      teacherId: ls.teacherId,
      teacherName: ls.teacherName,
      roomId: ls.roomId,
      room: ls.room,
      isLocked: true,
    })),
    requirements,
    config: options.config,
  }

  return {
    report,
    snapshot,
    yearLabel: year.label,
    yearStart: year.start,
    yearEnd: year.end,
    tenantId: scope.tenantId || year.tenantId || '',
    schoolId: scope.schoolId,
  }
}

export const timetableGeneratorService = {
  async validateReadiness(req: AuthRequest, body: Record<string, unknown> = {}) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'validate timetable readiness')
    const { report } = await buildReadinessAndSnapshot(req, {
      academicYearId: str(body.academicYearId) || undefined,
      divisionId: str(body.divisionId) || undefined,
      sourceVersionId: str(body.sourceVersionId) || undefined,
      config: {
        spreadEvenly: true,
        minimizeTeacherGaps: true,
        balanceDailyLoad: true,
        keepLockedSlots: true,
        timeLimitMs: 5000,
      },
    })
    return report
  },

  async startGeneration(req: AuthRequest, body: Record<string, unknown> = {}) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'generate timetable')
    const rawConfig = (body.config ?? {}) as Record<string, unknown>
    const config: SolverConfig = {
      spreadEvenly: rawConfig.spreadEvenly !== false,
      minimizeTeacherGaps: rawConfig.minimizeTeacherGaps !== false,
      balanceDailyLoad: rawConfig.balanceDailyLoad !== false,
      keepLockedSlots: rawConfig.keepLockedSlots !== false,
      timeLimitMs: Math.max(2000, Math.min(Number(rawConfig.timeLimitMs) || 6000, 15000)),
    }

    const sourceVersionId = str(body.sourceVersionId) || undefined
    const divisionId = str(body.divisionId) || ''
    const targetSections = Array.isArray(body.targetSections)
      ? (body.targetSections as TargetSectionInput[])
      : undefined
    const directDemands = Array.isArray(body.directDemands)
      ? (body.directDemands as DirectSubjectDemandInput[])
      : undefined
    const autoFillRemaining = Boolean(body.autoFillRemaining ?? rawConfig.autoFillRemaining)

    const { report, snapshot, yearLabel, yearStart, yearEnd, tenantId, schoolId } =
      await buildReadinessAndSnapshot(req, {
        academicYearId: str(body.academicYearId) || undefined,
        divisionId: divisionId || undefined,
        sourceVersionId,
        targetSections,
        directDemands,
        autoFillRemaining,
        config,
      })

    if (report.status === 'blocked' || !snapshot) {
      throw new AppError(
        400,
        report.blockers[0]?.message || 'School setup has blockers preventing timetable generation.',
        'READINESS_BLOCKED',
      )
    }

    const now = new Date().toISOString()
    const jobId = `ttjob-${uuidv4().slice(0, 8)}`
    const jobDoc = withTimestamps({
      id: jobId,
      tenantId,
      schoolId,
      academicYearId: report.academicYearId,
      divisionId,
      sourceVersionId,
      status: 'validating' as const,
      progress: 5,
      config: config as unknown as Record<string, unknown>,
      readinessReport: report as unknown as Record<string, unknown>,
      unplacedLessons: [],
      startedAt: now,
      createdBy: req.user?.sub || req.user?.email || 'system',
    })

    await TimetableGenerationJobModel.create(jobDoc)

    // Spawn worker asynchronously so Express response returns immediately
    const worker = createSolverWorker(snapshot)
    activeWorkers.set(jobId, worker)

    let settled = false

    worker.on('message', async (msg: {
      type: string
      status?: 'validating' | 'generating' | 'optimizing'
      progress?: number
      result?: {
        placedSlots: Array<Record<string, unknown>>
        unplacedLessons: IUnplacedLesson[]
        qualitySummary: IGenerationQualitySummary
      }
      error?: string
    }) => {
      if (msg.type === 'progress' && msg.status && typeof msg.progress === 'number') {
        await TimetableGenerationJobModel.updateOne(
          { id: jobId, status: { $nin: ['cancelled', 'completed', 'failed'] } },
          { $set: { status: msg.status, progress: msg.progress, updatedAt: new Date().toISOString() } },
        ).catch(() => undefined)
        return
      }

      if (msg.type === 'done' && msg.result) {
        settled = true
        activeWorkers.delete(jobId)

        try {
          const currentJob = await TimetableGenerationJobModel.findOne({ id: jobId }).lean()
          if (!currentJob || currentJob.status === 'cancelled') return

          const tenantFilter = { tenantId, schoolId }
          const latest = await TimetableVersionModel.findOne({
            ...tenantFilter,
            academicYearId: report.academicYearId,
          })
            .sort({ versionNumber: -1 })
            .lean()
          const versionNumber = (latest?.versionNumber ?? 0) + 1

          const versionName =
            str(body.draftName) || `${yearLabel || 'School'} Auto-Draft v${versionNumber}`

          const draftVersion = withTimestamps({
            id: `ttv-${uuidv4().slice(0, 8)}`,
            tenantId,
            schoolId,
            academicYearId: report.academicYearId,
            divisionId,
            name: versionName,
            versionNumber,
            status: 'draft' as const,
            effectiveFrom: yearStart || undefined,
            effectiveTo: yearEnd || undefined,
            sourceVersionId,
          })

          await TimetableVersionModel.create(draftVersion)

          // Independent Post-Generation Validation using Phase 1 validateSlotPlacement
          let hardViolations = 0
          const validatedDocs: Array<Record<string, unknown>> = []
          const extraUnplaced = [...msg.result.unplacedLessons]

          const syntheticReq = {
            user: {
              sub: req.user?.sub || 'auto-generator',
              email: req.user?.email,
              role: req.user?.role || 'admin',
              tenantId,
              schoolId,
            },
          } as unknown as AuthRequest

          // Persist slots incrementally or validate each against already accepted slots
          for (const rawSlot of msg.result.placedSlots) {
            try {
              const { payload } = await validateSlotPlacement(syntheticReq, {
                ...rawSlot,
                timetableVersionId: draftVersion.id,
                academicYearId: report.academicYearId,
                ignoreDutyWarning: true,
              })
              const slotDoc: Record<string, unknown> = {
                ...withTimestamps({
                  ...payload,
                  id: `tt-${uuidv4().slice(0, 8)}`,
                  tenantId,
                  schoolId,
                }),
              }
              await TimetableModel.create(slotDoc)
              validatedDocs.push(slotDoc)
            } catch (err) {
              hardViolations += 1
              extraUnplaced.push({
                className: String(rawSlot.class || ''),
                sectionName: String(rawSlot.section || ''),
                subjectName: String(rawSlot.subject || ''),
                teacherName: String(rawSlot.teacherName || ''),
                duration: 1,
                reason:
                  err instanceof Error
                    ? `Post-validation rejected slot: ${err.message}`
                    : 'Post-validation conflict',
              })
            }
          }

          await TimetableAuditLogModel.create(
            withTimestamps({
              id: `ttal-${uuidv4().slice(0, 8)}`,
              tenantId,
              schoolId,
              timetableVersionId: draftVersion.id,
              action: 'version_created',
              actorId: req.user?.sub || req.user?.email || 'system',
              entityType: 'timetable_version',
              entityId: draftVersion.id,
              newValues: {
                ...draftVersion,
                generatedSlotCount: validatedDocs.length,
                jobId,
              },
              reason: `Auto-generated draft (${validatedDocs.length} slots placed)`,
            }),
          )

          const qualitySummary: IGenerationQualitySummary = {
            ...msg.result.qualitySummary,
            placedCount: validatedDocs.length,
            unplacedCount: msg.result.qualitySummary.unplacedCount + hardViolations,
            hardViolations,
          }

          await TimetableGenerationJobModel.updateOne(
            { id: jobId },
            {
              $set: {
                status: 'completed',
                progress: 100,
                targetVersionId: draftVersion.id,
                qualitySummary,
                unplacedLessons: extraUnplaced,
                completedAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            },
          )

          await Promise.all([
            cacheDelPattern('cache:*/academics/timetable*'),
            cacheDelPattern('timetable:analytics:*'),
          ])
        } catch (err) {
          await TimetableGenerationJobModel.updateOne(
            { id: jobId },
            {
              $set: {
                status: 'failed',
                error: err instanceof Error ? err.message : String(err),
                completedAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            },
          )
        }
        return
      }

      if (msg.type === 'error') {
        settled = true
        activeWorkers.delete(jobId)
        await TimetableGenerationJobModel.updateOne(
          { id: jobId, status: { $ne: 'cancelled' } },
          {
            $set: {
              status: 'failed',
              error: msg.error || 'Solver worker failed',
              completedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          },
        ).catch(() => undefined)
      }
    })

    worker.on('error', async (err) => {
      activeWorkers.delete(jobId)
      if (!settled) {
        settled = true
        await TimetableGenerationJobModel.updateOne(
          { id: jobId, status: { $ne: 'cancelled' } },
          {
            $set: {
              status: 'failed',
              error: err.message,
              completedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          },
        ).catch(() => undefined)
      }
    })

    worker.on('exit', async (code) => {
      activeWorkers.delete(jobId)
      if (!settled && code !== 0) {
        await TimetableGenerationJobModel.updateOne(
          { id: jobId, status: { $nin: ['cancelled', 'completed', 'failed'] } },
          {
            $set: {
              status: 'failed',
              error: `Solver worker exited unexpectedly with code ${code}`,
              completedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          },
        ).catch(() => undefined)
      }
    })

    return jobDoc
  },

  async getJobStatus(req: AuthRequest, id: string) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'view timetable generation job')
    const tenantFilter = buildTenantFilter(req)
    const job = await TimetableGenerationJobModel.findOne({ ...tenantFilter, id }).lean()
    if (!job) throw new AppError(404, 'Generation job not found', 'JOB_NOT_FOUND')
    return job
  },

  async cancelJob(req: AuthRequest, id: string) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'cancel timetable generation job')
    const tenantFilter = buildTenantFilter(req)
    const job = await TimetableGenerationJobModel.findOne({ ...tenantFilter, id }).lean()
    if (!job) throw new AppError(404, 'Generation job not found', 'JOB_NOT_FOUND')

    const worker = activeWorkers.get(id)
    if (worker) {
      await worker.terminate().catch(() => undefined)
      activeWorkers.delete(id)
    }

    if (['completed', 'failed', 'cancelled'].includes(job.status)) {
      return job
    }

    return TimetableGenerationJobModel.findOneAndUpdate(
      { ...tenantFilter, id },
      {
        $set: {
          status: 'cancelled',
          completedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
      { new: true },
    ).lean()
  },
}
