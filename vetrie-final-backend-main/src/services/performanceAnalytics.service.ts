import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { StaffModel } from '../models/Staff.js'
import { StaffAppraisalModel } from '../models/StaffAppraisal.js'
import { APPRAISAL_BANDS } from '../constants/appraisalMatrix.js'

type Trend = 'up' | 'flat' | 'down'

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function percent(part: number, total: number): number {
  if (!total) return 0
  return Math.round((part / total) * 1000) / 10
}

function trendFrom(current: number | null, previous: number | null): Trend {
  if (current == null || previous == null) return 'flat'
  const delta = current - previous
  if (delta >= 0.05) return 'up'
  if (delta <= -0.05) return 'down'
  return 'flat'
}

function previousCycle(cycle: string): string {
  const year = Number(cycle)
  if (Number.isFinite(year)) return String(year - 1)
  return cycle
}

function inCycle(iso: string | undefined, cycle: string): boolean {
  return Boolean(iso && iso.slice(0, 4) === cycle)
}

export const performanceAnalyticsService = {
  async getDashboard(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const cycle = String(req.query.cycle || new Date().getFullYear())
    const prior = previousCycle(cycle)

    const [staff, appraisals, priorAppraisals, history] = await Promise.all([
      StaffModel.find(tenantFilter).lean(),
      StaffAppraisalModel.find({ ...tenantFilter, cycle }).lean(),
      StaffAppraisalModel.find({ ...tenantFilter, cycle: prior }).lean(),
      StaffAppraisalModel.find(tenantFilter).lean(),
    ])

    const eligible = staff.filter((s) => s.status === 'active' || s.status === 'on_leave')
    const staffById = new Map(staff.map((s) => [s.id, s]))
    const bandMeta = new Map(APPRAISAL_BANDS.map((b) => [b.label, b]))

    const ratings = appraisals.map((a) => a.rating)
    const avgRating = ratings.length ? round1(ratings.reduce((sum, n) => sum + n, 0) / ratings.length) : 0
    const topCount = appraisals.filter((a) => bandMeta.get(a.band)?.isTop).length
    const lowCount = appraisals.filter((a) => bandMeta.get(a.band)?.isLow).length

    const byDept = new Map<string, { ratings: number[]; top: number; low: number }>()
    for (const row of appraisals) {
      const member = staffById.get(row.staffId)
      const dept = member?.department || 'Unassigned'
      const bucket = byDept.get(dept) ?? { ratings: [], top: 0, low: 0 }
      bucket.ratings.push(row.rating)
      if (bandMeta.get(row.band)?.isTop) bucket.top += 1
      if (bandMeta.get(row.band)?.isLow) bucket.low += 1
      byDept.set(dept, bucket)
    }
    const priorByDept = new Map<string, number[]>()
    for (const row of priorAppraisals) {
      const member = staffById.get(row.staffId)
      const dept = member?.department || 'Unassigned'
      const list = priorByDept.get(dept) ?? []
      list.push(row.rating)
      priorByDept.set(dept, list)
    }

    const departments = [...byDept.entries()]
      .map(([department, bucket]) => {
        const avg = round1(bucket.ratings.reduce((sum, n) => sum + n, 0) / bucket.ratings.length)
        const priorRatings = priorByDept.get(department) ?? []
        const priorAvg = priorRatings.length
          ? round1(priorRatings.reduce((sum, n) => sum + n, 0) / priorRatings.length)
          : null
        return {
          department,
          avgRating: avg,
          appraised: bucket.ratings.length,
          topPerformersPct: percent(bucket.top, bucket.ratings.length),
          lowPerformersPct: percent(bucket.low, bucket.ratings.length),
          trend: trendFrom(avg, priorAvg),
        }
      })
      .sort((a, b) => a.department.localeCompare(b.department))

    const bandDistribution = APPRAISAL_BANDS.map((band) => ({
      band: band.label,
      count: appraisals.filter((a) => a.band === band.label).length,
    }))

    const cycles = [...new Set(history.map((a) => a.cycle))].sort()
    const yearOnYear = cycles.map((c) => {
      const rows = history.filter((a) => a.cycle === c)
      const avg = rows.length ? round1(rows.reduce((sum, a) => sum + a.rating, 0) / rows.length) : 0
      return { cycle: c, avgRating: avg, count: rows.length }
    })

    const topVsLowByDepartment = departments.map((d) => ({
      department: d.department,
      top: d.topPerformersPct,
      low: d.lowPerformersPct,
    }))

    const exited = staff.filter((s) => {
      const left = s.status === 'resigned' || s.status === 'terminated'
        || s.lifecyclePhase === 'exit_closed'
      if (!left) return false
      return inCycle(s.exitClosedAt, cycle) || inCycle(s.exitInitiatedAt, cycle) || inCycle(s.lastAppraisalAt, cycle)
    })
    const attritionByBand = APPRAISAL_BANDS.map((band) => {
      const count = exited.filter((s) => {
        const row = appraisals.find((a) => a.staffId === s.id)
          || history.filter((a) => a.staffId === s.id).sort((a, b) => b.cycle.localeCompare(a.cycle))[0]
        return row?.band === band.label
      }).length
      return { band: band.label, count, sharePct: percent(count, exited.length) }
    })

    const actionCounts = APPRAISAL_BANDS.map((band) => ({
      hrAction: band.hrAction,
      count: appraisals.filter((a) => a.hrAction === band.hrAction).length,
    }))

    const staffRows = appraisals.map((row) => {
      const member = staffById.get(row.staffId)
      return {
        staffId: row.staffId,
        name: member ? `${member.firstName} ${member.lastName}` : 'Unknown',
        employeeId: member?.employeeId || '',
        department: member?.department || 'Unassigned',
        designation: member?.designation || '',
        rating: row.rating,
        kraScore: row.kraScore ?? null,
        feedbackScore: row.feedbackScore ?? null,
        compositeScore: row.compositeScore ?? row.rating,
        staffCategory: row.staffCategory || member?.staffCategory || '',
        band: row.band,
        incrementPercent: row.incrementPercent,
        hrAction: row.hrAction,
        status: member?.status || 'active',
      }
    }).sort((a, b) => b.rating - a.rating)

    const availableCycles = [...new Set([...cycles, cycle])].sort().reverse()

    return {
      cycle,
      previousCycle: prior,
      kpis: {
        avgRating,
        topPerformersPct: percent(topCount, appraisals.length),
        lowPerformersPct: percent(lowCount, appraisals.length),
        appraised: appraisals.length,
        eligible: eligible.length,
      },
      departments,
      bandDistribution,
      yearOnYear,
      topVsLowByDepartment,
      attrition: {
        exited: exited.length,
        byBand: attritionByBand,
      },
      hrActions: actionCounts,
      staff: staffRows,
      availableCycles,
      bands: APPRAISAL_BANDS,
    }
  },
}
