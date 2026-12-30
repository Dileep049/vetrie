import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { SchoolSetupModel, type ISchoolSetup, type SetupStepState } from '../models/SchoolSetup.js'
import { SetupTemplateModel } from '../models/SetupTemplate.js'
import { SchoolModel } from '../models/School.js'
import { DivisionModel } from '../models/Division.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { CampusBlockModel } from '../models/CampusBlock.js'
import { SubjectModel } from '../models/Subject.js'
import { SubjectWorkloadModel } from '../models/SubjectWorkload.js'
import { BellScheduleModel } from '../models/BellSchedule.js'
import { StaffModel } from '../models/Staff.js'
import { withTimestamps } from '../models/base.js'
import {
  SCHOOL_MANAGE_ROLES,
  SETUP_STEP_IDS,
  type SetupStepConfig,
  type SetupStepId,
} from '../constants/setupDefaults.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { assertRole, requireSchoolScope, type SchoolScope } from './base/schoolScope.js'
import { ensureCatalog } from './schoolCatalog.service.js'
import { resolveSteps, setupTemplateService } from './setupTemplate.service.js'
import { syncTeachingStaffRoles } from './hrRoleSync.service.js'
import { loadSampleSchoolData, rolloverAcademicYear, type RolloverInput } from './schoolSetupSamples.service.js'

export interface StepCheck {
  ok: boolean
  messages: string[]
}

const toMin = (t: string) => {
  const [h, m] = String(t || '0:0').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

async function currentYear(scope: SchoolScope) {
  return (
    (await AcademicYearModel.findOne({ schoolId: scope.schoolId, isCurrent: true }).lean())
    ?? (await AcademicYearModel.findOne({ schoolId: scope.schoolId }).sort({ createdAt: -1 }).lean())
  )
}

/** Same rules the mockup enforced client-side, evaluated against stored data. */
const STEP_VALIDATORS: Record<SetupStepId, (scope: SchoolScope) => Promise<string[]>> = {
  async profile(scope) {
    const msgs: string[] = []
    const school = await SchoolModel.findOne({ id: scope.schoolId }).lean()
    if (!school?.name?.trim()) msgs.push('Enter the school name.')
    if (!school?.principalId && !school?.principalName?.trim()) msgs.push('Choose a principal.')
    const divisions = await DivisionModel.find({ schoolId: scope.schoolId }).lean()
    if (!divisions.length) msgs.push('Include at least one division.')
    for (const d of divisions) {
      if (!d.syllabuses.length) msgs.push(`${d.name}: choose at least one syllabus.`)
    }
    return msgs
  },

  async year(scope) {
    const msgs: string[] = []
    const year = await currentYear(scope)
    if (!year) return ['Create the academic year.']
    if (!year.terms.length) msgs.push('Add at least one term.')
    for (const t of year.terms) {
      if (!t.name) msgs.push('Every term needs a name.')
      if (!t.start || !t.end || t.start >= t.end) msgs.push(`${t.name || 'Term'}: end date must be after start date.`)
    }
    const sortedTerms = [...year.terms].filter((t) => t.start && t.end).sort((a, b) => a.start.localeCompare(b.start))
    for (let i = 1; i < sortedTerms.length; i += 1) {
      if (sortedTerms[i].start <= sortedTerms[i - 1].end) {
        msgs.push(`Terms overlap: ${sortedTerms[i - 1].name} and ${sortedTerms[i].name}.`)
      }
    }
    if (year.weekends.length === 7 && year.weekends.every(Boolean)) msgs.push('At least one working day is required.')
    return msgs
  },

  async structure(scope) {
    const msgs: string[] = []
    const divisions = await DivisionModel.find({ schoolId: scope.schoolId }).lean()
    const grades = await SchoolClassModel.find({ schoolId: scope.schoolId, status: 'active' }).lean()
    for (const d of divisions) {
      const own = grades.filter((g) => g.divisionId === d.id)
      if (!own.length) msgs.push(`${d.name}: add at least one grade.`)
    }
    for (const g of grades) {
      if (!g.sections.length) msgs.push(`${g.gradeLabel}: add at least one section.`)
      if (g.capacityMode === 'dynamic' && g.sections.some((s) => (s.capacityMode ?? 'fixed') === 'fixed')) {
        msgs.push(`${g.gradeLabel}: a dynamic grade cannot have fixed-capacity sections.`)
      }
    }
    return msgs
  },

  async campus(scope) {
    const count = await CampusBlockModel.countDocuments({ schoolId: scope.schoolId })
    return count ? [] : ['Add at least one block.']
  },

  async curriculum(scope) {
    const msgs: string[] = []
    const subjects = await SubjectModel.find({ schoolId: scope.schoolId }).lean()
    if (!subjects.length) return ['Add at least one subject.']
    for (const s of subjects) {
      if (!s.gradeIds.length) msgs.push(`${s.code}: choose the grades it applies to.`)
      if (!(s.lessonsPerWeek > 0)) msgs.push(`${s.code}: lessons per week must be more than 0.`)
    }
    return msgs
  },

  async workload(scope) {
    const rows = await SubjectWorkloadModel.find({ schoolId: scope.schoolId }).lean()
    if (!rows.length) return ['Generate workload assignments.']
    const staffCount = await StaffModel.countDocuments({
      schoolId: scope.schoolId,
      status: { $in: ['active', 'on_leave'] },
    })
    if (staffCount === 0) return []
    const missing = rows.filter((r) => !r.teacherId && !(r.allocations ?? []).some((a) => a.teacherId)).length
    return missing ? [`Assign a teacher to ${missing} subject(s).`] : []
  },

  async timetable(scope) {
    const year = await currentYear(scope)
    if (!year) return ['Create the academic year first.']
    const schedules = await BellScheduleModel.find({ schoolId: scope.schoolId, academicYearId: year.id }).lean()
    if (!schedules.length) return ['Configure the bell schedule.']
    const msgs: string[] = []
    for (const s of schedules) {
      const label = s.divisionId ? `${s.name} schedule` : 'Bell schedule'
      const start = toMin(s.dayStart)
      const end = toMin(s.dayEnd)
      if (end <= start) msgs.push(`${label}: day end must be after day start.`)
      if (!(s.lessonsPerDay > 0) || !(s.lessonMinutes > 0)) msgs.push(`${label}: set lessons per day and lesson length.`)
      const sorted = [...s.breaks].sort((a, b) => toMin(a.start) - toMin(b.start))
      let breakTotal = 0
      sorted.forEach((b, i) => {
        const bs = toMin(b.start)
        const be = toMin(b.end)
        if (be <= bs) msgs.push(`${label}: ${b.label} must end after it starts.`)
        if (bs < start || be > end) msgs.push(`${label}: ${b.label} falls outside school hours.`)
        if (i > 0 && bs < toMin(sorted[i - 1].end)) msgs.push(`${label}: ${b.label} overlaps ${sorted[i - 1].label}.`)
        breakTotal += Math.max(0, be - bs)
      })
      const assembly = s.assemblySlot && !(s.assemblyPeriod && s.assemblyPeriod > 0) ? s.assemblyMinutes || 0 : 0
      const finish = start + assembly + s.lessonsPerDay * s.lessonMinutes + breakTotal
      if (finish > end) {
        const hh = String(Math.floor(finish / 60)).padStart(2, '0')
        const mm = String(finish % 60).padStart(2, '0')
        msgs.push(`${label}: the day runs until ${hh}:${mm}, past the ${s.dayEnd} end time.`)
      }
    }
    return msgs
  },

  async review() {
    return []
  },
}

async function checkStep(scope: SchoolScope, id: SetupStepId): Promise<StepCheck> {
  const messages = await STEP_VALIDATORS[id](scope)
  return { ok: messages.length === 0, messages }
}

async function invalidate() {
  await cacheDelPattern('cache:*/school/setup*')
}

async function templateSteps(setup: Pick<ISchoolSetup, 'templateId'> | null, tenantId: string) {
  if (setup?.templateId) {
    const t = await SetupTemplateModel.findOne({ id: setup.templateId }).lean()
    if (t) return { template: t, steps: t.steps as SetupStepConfig[] }
  }
  const t = await setupTemplateService.findDefault(tenantId)
  return { template: t, steps: (t?.steps as SetupStepConfig[]) ?? undefined }
}

async function buildState(scope: SchoolScope, setup: ISchoolSetup | null, includeChecks: boolean) {
  const { template, steps: tSteps } = await templateSteps(setup, scope.tenantId)
  const steps = resolveSteps(tSteps, setup?.stepOverrides ?? [])
  const stepStatus = (setup?.stepStatus ?? {}) as Record<string, SetupStepState>
  const checks: Record<string, StepCheck> = {}
  if (includeChecks) {
    await Promise.all(
      steps.filter((s) => s.enabled).map(async (s) => {
        checks[s.id] = await checkStep(scope, s.id)
      }),
    )
  }
  const school = await SchoolModel.findOne({ id: scope.schoolId }).lean()
  return {
    schoolId: scope.schoolId,
    tenantId: scope.tenantId,
    schoolName: school?.name ?? '',
    isSetupCompleted: Boolean(school?.isSetupCompleted || setup?.status === 'completed'),
    status: setup?.status ?? 'not_started',
    templateId: setup?.templateId ?? template?.id ?? null,
    templateName: template?.name ?? 'Standard setup',
    catalogPreset: template?.catalogPreset ?? 'default',
    steps: steps.map((s) => ({ ...s, state: stepStatus[s.id] ?? 'pending' })),
    stepOverrides: setup?.stepOverrides ?? [],
    currentStepId: setup?.currentStepId ?? steps.find((s) => s.enabled)?.id ?? 'profile',
    lastCompletedStep: setup?.lastCompletedStep ?? 0,
    stepDrafts: setup?.stepDrafts ?? {},
    startedBy: setup?.startedBy,
    handedOverTo: setup?.handedOverTo,
    handedOverAt: setup?.handedOverAt,
    completedAt: setup?.completedAt,
    checks,
  }
}

async function loadSetup(scope: SchoolScope) {
  return (await SchoolSetupModel.findOne({ schoolId: scope.schoolId }).lean()) as ISchoolSetup | null
}

async function requireSetup(scope: SchoolScope) {
  const setup = await loadSetup(scope)
  if (!setup) throw new AppError(400, 'Setup has not been started for this school')
  return setup
}

async function patchSetup(scope: SchoolScope, patch: Record<string, unknown>) {
  await SchoolSetupModel.updateOne(
    { schoolId: scope.schoolId },
    { $set: { ...patch, updatedAt: new Date().toISOString() } },
  )
  await invalidate()
}

export const schoolSetupService = {
  async get(req: AuthRequest, includeChecks = true) {
    const scope = await requireSchoolScope(req)
    const setup = await loadSetup(scope)
    const canManage = SCHOOL_MANAGE_ROLES.has(req.user?.role ?? '')
    return buildState(scope, setup, includeChecks && canManage)
  },

  async validateStep(req: AuthRequest, stepId: SetupStepId) {
    return checkStep(await requireSchoolScope(req), stepId)
  },

  async init(req: AuthRequest, body: { templateId?: string; restart?: boolean }) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'start school setup')
    const scope = await requireSchoolScope(req)
    const existing = await loadSetup(scope)
    if (existing && !body.restart && existing.status !== 'not_started') {
      return buildState(scope, existing, true)
    }

    let templateId = body.templateId
    if (templateId) {
      const t = await SetupTemplateModel.findOne({ id: templateId }).lean()
      if (!t) throw new AppError(404, 'Setup template not found')
      if (t.tenantId && t.tenantId !== scope.tenantId) throw new AppError(400, 'Template belongs to another tenant')
    } else {
      templateId = (await setupTemplateService.findDefault(scope.tenantId))?.id
    }
    const template = templateId ? await SetupTemplateModel.findOne({ id: templateId }).lean() : null
    await ensureCatalog(scope, template?.catalogPreset ?? 'default', Boolean(body.restart))

    const data = {
      templateId,
      status: 'in_progress' as const,
      stepStatus: {},
      stepOverrides: existing?.stepOverrides ?? [],
      startedBy: req.user?.sub,
      currentStepId: undefined,
      completedAt: undefined,
    }
    if (existing) {
      await patchSetup(scope, data)
    } else {
      await SchoolSetupModel.create(
        withTimestamps({ id: `setup-${uuidv4().slice(0, 8)}`, ...scope, ...data }),
      )
      await invalidate()
    }
    return buildState(scope, await loadSetup(scope), true)
  },

  async setStepStatus(req: AuthRequest, stepId: SetupStepId, body: { status: SetupStepState; currentStepId?: string }) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'update setup progress')
    const scope = await requireSchoolScope(req)
    const setup = await requireSetup(scope)
    const state = await buildState(scope, setup, false)
    const step = state.steps.find((s) => s.id === stepId)
    if (!step) throw new AppError(400, `Step ${stepId} is not part of this setup`)
    if (step.locked || !step.enabled) {
      throw new AppError(403, 'This step is locked by Admin in Setup Steps settings.')
    }

    if (body.status === 'done') {
      const check = await checkStep(scope, stepId)
      if (!check.ok) throw new AppError(400, check.messages.join(' '), 'SETUP_STEP_INVALID')
    }
    if (body.status === 'skipped' && step.required) {
      throw new AppError(400, `Step ${stepId} is required and cannot be skipped`)
    }

    const stepStatus = { ...(setup.stepStatus ?? {}), [stepId]: body.status }
    const stepNum = SETUP_STEP_IDS.indexOf(stepId) + 1
    const lastCompletedStep =
      body.status === 'done'
        ? Math.max(setup.lastCompletedStep ?? 0, stepNum)
        : (setup.lastCompletedStep ?? 0)
    await patchSetup(scope, {
      stepStatus,
      lastCompletedStep,
      currentStepId: body.currentStepId ?? setup.currentStepId,
      ...(setup.status === 'not_started' ? { status: 'in_progress' } : {}),
    })
    return buildState(scope, await loadSetup(scope), true)
  },

  async saveStepDraft(
    req: AuthRequest,
    stepKey: string,
    body: { draft?: Record<string, unknown>; markCompleted?: boolean; currentStepId?: SetupStepId },
  ) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'save setup draft')
    const scope = await requireSchoolScope(req)
    let setup = await loadSetup(scope)
    if (!setup) {
      await schoolSetupService.init(req, {})
      setup = await loadSetup(scope)
    }
    const num = Number(stepKey)
    const stepId: SetupStepId | undefined =
      Number.isInteger(num) && num >= 1 && num <= SETUP_STEP_IDS.length
        ? SETUP_STEP_IDS[num - 1]
        : (SETUP_STEP_IDS.includes(stepKey as SetupStepId) ? (stepKey as SetupStepId) : undefined)
    if (!stepId) throw new AppError(400, `Unknown setup step: ${stepKey}`)
    const state = await buildState(scope, setup, false)
    const targetStep = state.steps.find((s) => s.id === stepId)
    if (targetStep && (targetStep.locked || !targetStep.enabled)) {
      throw new AppError(403, 'This step is locked by Admin in Setup Steps settings.')
    }

    const stepNum = SETUP_STEP_IDS.indexOf(stepId) + 1
    const nextDrafts = {
      ...(setup?.stepDrafts ?? {}),
      ...(body.draft !== undefined ? { [stepId]: body.draft } : {}),
    }
    const nextStatus = { ...(setup?.stepStatus ?? {}) }
    if (body.markCompleted) nextStatus[stepId] = 'done'

    await patchSetup(scope, {
      stepDrafts: nextDrafts,
      stepStatus: nextStatus,
      currentStepId: body.currentStepId ?? stepId,
      lastCompletedStep: body.markCompleted
        ? Math.max(setup?.lastCompletedStep ?? 0, stepNum)
        : (setup?.lastCompletedStep ?? 0),
      ...(setup?.status === 'not_started' ? { status: 'in_progress' } : {}),
    })
    return buildState(scope, await loadSetup(scope), true)
  },

  async reset(req: AuthRequest) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'reset school setup')
    const scope = await requireSchoolScope(req)
    const existing = await loadSetup(scope)
    await SchoolModel.updateOne(
      { id: scope.schoolId },
      { $set: { isSetupCompleted: false, updatedAt: new Date().toISOString() } },
    )
    if (existing) {
      await patchSetup(scope, {
        status: 'in_progress',
        stepStatus: {},
        currentStepId: 'profile',
        lastCompletedStep: 0,
        stepDrafts: {},
        completedAt: undefined,
        completedBy: undefined,
      })
    } else {
      await schoolSetupService.init(req, { restart: true })
    }
    await cacheDelPattern('cache:*/school/setup*')
    return buildState(scope, await loadSetup(scope), true)
  },

  async loadSample(req: AuthRequest, preset: 'cbse' | 'igcse' | 'combined' = 'combined') {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'load sample school data')
    const scope = await requireSchoolScope(req)
    await loadSampleSchoolData(req, scope, preset)
    return buildState(scope, await loadSetup(scope), true)
  },

  async rollover(req: AuthRequest, body: RolloverInput) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'rollover academic year')
    const scope = await requireSchoolScope(req)
    return rolloverAcademicYear(scope, body)
  },

  async setOverrides(
    req: AuthRequest,
    stepOverrides: Array<{ id?: string; stepKey?: string; enabled?: boolean; required?: boolean; locked?: boolean; order?: number }>,
  ) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'customise setup steps')
    const scope = await requireSchoolScope(req)
    let setup = await loadSetup(scope)
    if (!setup) {
      await schoolSetupService.init(req, {})
      setup = await loadSetup(scope)
    }
    const normalized = stepOverrides
      .map((s, idx) => ({
        id: String(s.id ?? s.stepKey ?? ''),
        enabled: s.enabled,
        required: s.required,
        locked: Boolean(s.locked ?? false),
        order: s.order ?? idx,
      }))
      .filter((s) => SETUP_STEP_IDS.includes(s.id as SetupStepId))

    const { steps } = await templateSteps(setup, scope.tenantId)
    resolveSteps(steps, normalized)
    await patchSetup(scope, { stepOverrides: normalized })
    return buildState(scope, await loadSetup(scope), true)
  },

  async handover(req: AuthRequest, body: { handedOverTo?: string }) {
    assertRole(req, new Set(['super_admin']), 'hand over setup')
    const scope = await requireSchoolScope(req)
    await requireSetup(scope)
    await patchSetup(scope, {
      status: 'handed_over',
      handedOverTo: body.handedOverTo ?? '',
      handedOverAt: new Date().toISOString(),
    })
    return buildState(scope, await loadSetup(scope), true)
  },

  async complete(req: AuthRequest) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'complete setup')
    const scope = await requireSchoolScope(req)
    const setup = await requireSetup(scope)
    const state = await buildState(scope, setup, false)
    const problems: string[] = []
    for (const step of state.steps) {
      if (!step.enabled || step.locked || step.id === 'review') continue
      if (step.required && step.state !== 'done') problems.push(`Step "${step.id}" is not finished.`)
      if (step.state === 'done') {
        const check = await checkStep(scope, step.id)
        if (!check.ok) problems.push(...check.messages)
      }
    }
    if (problems.length) throw new AppError(400, problems.join(' '), 'SETUP_INCOMPLETE')

    const year = await currentYear(scope)
    if (year) {
      await AcademicYearModel.updateMany(
        { schoolId: scope.schoolId, id: { $ne: year.id }, isCurrent: true },
        { $set: { isCurrent: false } },
      )
      await AcademicYearModel.updateOne(
        { id: year.id },
        { $set: { status: 'active', isCurrent: true, updatedAt: new Date().toISOString() } },
      )
      await cacheDelPattern('cache:*/academics/years*')
    }
    await SchoolModel.updateOne(
      { id: scope.schoolId },
      { $set: { isSetupCompleted: true, updatedAt: new Date().toISOString() } },
    )
    await syncTeachingStaffRoles(scope)
    await patchSetup(scope, {
      status: 'completed',
      stepStatus: { ...(setup.stepStatus ?? {}), review: 'done' },
      lastCompletedStep: SETUP_STEP_IDS.length,
      completedAt: new Date().toISOString(),
      completedBy: req.user?.sub,
    })
    return buildState(scope, await loadSetup(scope), false)
  },
}
