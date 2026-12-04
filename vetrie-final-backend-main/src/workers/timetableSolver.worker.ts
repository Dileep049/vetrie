import { parentPort, workerData } from 'node:worker_threads'
import { doesDutyClashWithSlot, type BellScheduleLike } from '../utils/timetableHelpers.js'

export interface SolverRoomSnapshot {
  id: string
  label: string
  kind: string
  code?: string
  isSpecial: boolean
  capacity?: number
  gradeId?: string
  sectionId?: string
}

export interface SolverDutySnapshot {
  dutyType: string
  dayPattern?: string
  slotsPerWeek: number
  notes?: string
}

export interface SolverLockedSlotSnapshot {
  classId?: string
  sectionId?: string
  class: string
  section: string
  dayOfWeek: string
  period: number
  startTime: string
  endTime: string
  subjectId?: string
  subject: string
  teacherId: string
  teacherName: string
  roomId?: string
  room?: string
  isLocked: boolean
}

export interface SolverRequirementSnapshot {
  classId: string
  sectionId: string
  className: string
  sectionName: string
  sectionSize: number
  subjectId?: string
  subjectName: string
  teacherId: string
  teacherName: string
  lessonsPerWeek: number
  lessonSplitPattern?: string
  preferredRoomId?: string
  requiredRoomIds?: string[]
  requiredRoomCodes?: string[]
}

export interface SolverConfig {
  spreadEvenly: boolean
  minimizeTeacherGaps: boolean
  balanceDailyLoad: boolean
  keepLockedSlots: boolean
  timeLimitMs: number
}

export interface SolverInputSnapshot {
  workingDays: string[]
  lessonsPerDay: number
  periodTimes: Array<{ period: number; startTime: string; endTime: string }>
  bellSchedule: BellScheduleLike | null
  rooms: SolverRoomSnapshot[]
  dutiesByTeacher: Record<string, SolverDutySnapshot[]>
  lockedSlots: SolverLockedSlotSnapshot[]
  requirements: SolverRequirementSnapshot[]
  config: SolverConfig
}

interface PlacementUnit {
  unitId: string
  reqIndex: number
  classId: string
  sectionId: string
  sectionKey: string
  className: string
  sectionName: string
  sectionSize: number
  subjectId?: string
  subjectName: string
  teacherId: string
  teacherName: string
  duration: 1 | 2
  eligibleRoomIds: Array<string | null>
  isSpecialist: boolean
}

interface PlacedUnitState {
  unit: PlacementUnit
  dayIdx: number
  startPeriod: number
  roomId: string | null
  locked: boolean
}

function postProgress(status: 'validating' | 'generating' | 'optimizing', progress: number) {
  parentPort?.postMessage({ type: 'progress', status, progress })
}

function expandRequirementUnits(
  req: SolverRequirementSnapshot,
  reqIndex: number,
  lockedCountForReq: number,
  eligibleRoomIds: Array<string | null>,
  isSpecialist: boolean,
): PlacementUnit[] {
  let remaining = Math.max(0, req.lessonsPerWeek - lockedCountForReq)
  if (remaining === 0) return []

  const durations: Array<1 | 2> = []
  const pattern = (req.lessonSplitPattern || '').toUpperCase().replace(/[^DS]/g, '')

  for (const ch of pattern) {
    if (remaining <= 0) break
    if (ch === 'D' && remaining >= 2) {
      durations.push(2)
      remaining -= 2
    } else {
      durations.push(1)
      remaining -= 1
    }
  }
  while (remaining > 0) {
    durations.push(1)
    remaining -= 1
  }

  return durations.map((duration, idx) => ({
    unitId: `${req.classId}:${req.sectionId}:${req.subjectName}:${reqIndex}:${idx}`,
    reqIndex,
    classId: req.classId,
    sectionId: req.sectionId,
    sectionKey: `${req.classId}::${req.sectionId}`,
    className: req.className,
    sectionName: req.sectionName,
    sectionSize: req.sectionSize,
    subjectId: req.subjectId,
    subjectName: req.subjectName,
    teacherId: req.teacherId,
    teacherName: req.teacherName,
    duration,
    eligibleRoomIds,
    isSpecialist,
  }))
}

function runSolver(input: SolverInputSnapshot) {
  const startWall = Date.now()
  const { workingDays, lessonsPerDay, periodTimes, bellSchedule, rooms, dutiesByTeacher, lockedSlots, requirements, config } =
    input
  const numDays = workingDays.length
  const totalTimeLimit = Math.max(1500, Math.min(config.timeLimitMs || 6000, 15000))
  const backtrackDeadline = startWall + Math.floor(totalTimeLimit * 0.55)
  const optimizeDeadline = startWall + totalTimeLimit

  const periodTimeMap = new Map(periodTimes.map((p) => [p.period, p]))
  const roomById = new Map(rooms.map((r) => [r.id, r]))

  postProgress('generating', 15)

  // Occupancy sets: key format
  const teacherBusy = new Set<string>() // `${teacherId}::${d}::${p}`
  const sectionBusy = new Set<string>() // `${sectionKey}::${d}::${p}`
  const roomBusy = new Set<string>() // `${roomId}::${d}::${p}`
  const dutyBlocked = new Set<string>() // `${teacherId}::${d}::${p}`

  for (const [teacherId, duties] of Object.entries(dutiesByTeacher)) {
    for (let d = 0; d < numDays; d += 1) {
      const dayName = workingDays[d]
      for (let p = 1; p <= lessonsPerDay; p += 1) {
        const pt = periodTimeMap.get(p) ?? { startTime: '08:00', endTime: '08:40' }
        const hasClash = duties.some(
          (duty) => doesDutyClashWithSlot(duty, dayName, p, pt.startTime, pt.endTime, bellSchedule).hardClash,
        )
        if (hasClash) dutyBlocked.add(`${teacherId}::${d}::${p}`)
      }
    }
  }

  const placedStates: PlacedUnitState[] = []
  const lockedCounts = new Map<string, number>()

  // 1. Place locked slots first
  if (config.keepLockedSlots && lockedSlots.length > 0) {
    for (const ls of lockedSlots) {
      const d = workingDays.indexOf(ls.dayOfWeek.toLowerCase())
      if (d < 0 || ls.period < 1 || ls.period > lessonsPerDay) continue
      const secKey = ls.classId && ls.sectionId ? `${ls.classId}::${ls.sectionId}` : `${ls.class}::${ls.section}`
      const tKey = `${ls.teacherId}::${d}::${ls.period}`
      const sKey = `${secKey}::${d}::${ls.period}`
      const rKey = ls.roomId ? `${ls.roomId}::${d}::${ls.period}` : null

      if (teacherBusy.has(tKey) || sectionBusy.has(sKey) || (rKey && roomBusy.has(rKey))) {
        continue
      }

      teacherBusy.add(tKey)
      sectionBusy.add(sKey)
      if (rKey) roomBusy.add(rKey)

      const countKey = `${secKey}::${ls.subject.trim().toLowerCase()}`
      lockedCounts.set(countKey, (lockedCounts.get(countKey) ?? 0) + 1)

      placedStates.push({
        unit: {
          unitId: `locked:${secKey}:${d}:${ls.period}`,
          reqIndex: -1,
          classId: ls.classId || '',
          sectionId: ls.sectionId || '',
          sectionKey: secKey,
          className: ls.class,
          sectionName: ls.section,
          sectionSize: 0,
          subjectId: ls.subjectId,
          subjectName: ls.subject,
          teacherId: ls.teacherId,
          teacherName: ls.teacherName,
          duration: 1,
          eligibleRoomIds: [ls.roomId || null],
          isSpecialist: false,
        },
        dayIdx: d,
        startPeriod: ls.period,
        roomId: ls.roomId || null,
        locked: true,
      })
    }
  }

  // 2. Build placement units with eligible rooms
  const units: PlacementUnit[] = []
  requirements.forEach((req, reqIdx) => {
    const secKey = `${req.classId}::${req.sectionId}`
    const lockedAlready = lockedCounts.get(`${secKey}::${req.subjectName.trim().toLowerCase()}`) ?? 0

    let eligibleRooms: SolverRoomSnapshot[] = []
    let isSpecialist = false

    const reqIds = new Set((req.requiredRoomIds || []).filter(Boolean))
    const reqCodes = new Set((req.requiredRoomCodes || []).map((c) => c.trim().toUpperCase()).filter(Boolean))

    const capacityOk = (r: SolverRoomSnapshot) =>
      typeof r.capacity !== 'number' || r.capacity <= 0 || r.capacity >= req.sectionSize

    if (req.preferredRoomId) {
      const preferred = roomById.get(req.preferredRoomId)
      if (preferred) {
        eligibleRooms = [preferred]
      }
    }

    if (eligibleRooms.length === 0 && (reqIds.size > 0 || reqCodes.size > 0)) {
      isSpecialist = true
      eligibleRooms = rooms.filter(
        (r) =>
          capacityOk(r) &&
          (reqIds.has(r.id) || (r.code ? reqCodes.has(r.code.trim().toUpperCase()) : false)),
      )
    }

    if (eligibleRooms.length === 0) {
      const pinned = rooms.filter(
        (r) => r.gradeId === req.classId && r.sectionId === req.sectionId && capacityOk(r),
      )
      const general = rooms.filter(
        (r) => !r.isSpecial && capacityOk(r) && !(r.gradeId === req.classId && r.sectionId === req.sectionId),
      )
      const fallback = rooms.filter((r) => capacityOk(r))
      eligibleRooms = pinned.length > 0 || general.length > 0 ? [...pinned, ...general] : fallback
    }

    const eligibleIds: Array<string | null> =
      rooms.length === 0
        ? [null]
        : req.preferredRoomId || isSpecialist
          ? eligibleRooms.map((r) => r.id)
          : [...eligibleRooms.map((r) => r.id), null]

    units.push(
      ...expandRequirementUnits(req, reqIdx, lockedAlready, eligibleIds, isSpecialist),
    )
  })

  const totalRequired = units.reduce((sum, u) => sum + u.duration, 0) + placedStates.length

  function isPeriodBlockFree(
    unit: PlacementUnit,
    d: number,
    startP: number,
    roomId: string | null,
  ): boolean {
    if (startP + unit.duration - 1 > lessonsPerDay) return false
    for (let offset = 0; offset < unit.duration; offset += 1) {
      const p = startP + offset
      if (teacherBusy.has(`${unit.teacherId}::${d}::${p}`)) return false
      if (dutyBlocked.has(`${unit.teacherId}::${d}::${p}`)) return false
      if (sectionBusy.has(`${unit.sectionKey}::${d}::${p}`)) return false
      if (roomId && roomBusy.has(`${roomId}::${d}::${p}`)) return false
    }
    return true
  }

  function occupy(unit: PlacementUnit, d: number, startP: number, roomId: string | null, add: boolean) {
    for (let offset = 0; offset < unit.duration; offset += 1) {
      const p = startP + offset
      const tKey = `${unit.teacherId}::${d}::${p}`
      const sKey = `${unit.sectionKey}::${d}::${p}`
      const rKey = roomId ? `${roomId}::${d}::${p}` : null
      if (add) {
        teacherBusy.add(tKey)
        sectionBusy.add(sKey)
        if (rKey) roomBusy.add(rKey)
      } else {
        teacherBusy.delete(tKey)
        sectionBusy.delete(sKey)
        if (rKey) roomBusy.delete(rKey)
      }
    }
  }

  function findCandidateSlots(unit: PlacementUnit): Array<{ d: number; p: number; roomId: string | null }> {
    const out: Array<{ d: number; p: number; roomId: string | null }> = []
    for (let d = 0; d < numDays; d += 1) {
      for (let p = 1; p <= lessonsPerDay - unit.duration + 1; p += 1) {
        for (const rId of unit.eligibleRoomIds) {
          if (isPeriodBlockFree(unit, d, p, rId)) {
            out.push({ d, p, roomId: rId })
            break // one available room per (d,p) keeps branching small and fast
          }
        }
      }
    }
    return out
  }

  // 3. MRV Ordering (fewest valid slots -> doubles -> specialist -> higher teacher demand)
  const teacherDemandCount = new Map<string, number>()
  for (const u of units) {
    teacherDemandCount.set(u.teacherId, (teacherDemandCount.get(u.teacherId) ?? 0) + u.duration)
  }

  const orderedUnits = [...units].sort((a, b) => {
    const domDiff = findCandidateSlots(a).length - findCandidateSlots(b).length
    if (domDiff !== 0) return domDiff
    if (a.duration !== b.duration) return b.duration - a.duration
    if (a.isSpecialist !== b.isSpecialist) return a.isSpecialist ? -1 : 1
    return (teacherDemandCount.get(b.teacherId) ?? 0) - (teacherDemandCount.get(a.teacherId) ?? 0)
  })

  // Quick soft-heuristic preference when picking candidate during constructive placement
  const sectionDaySubjects = new Map<string, number>()
  const sectionDayCount = new Map<string, number>()

  function candidateHeuristicCost(unit: PlacementUnit, d: number, p: number): number {
    let cost = 0
    if (config.spreadEvenly) {
      const sameDayCount = sectionDaySubjects.get(`${unit.sectionKey}::${d}::${unit.subjectName}`) ?? 0
      cost += sameDayCount * 25
    }
    if (config.balanceDailyLoad) {
      const dayLoad = sectionDayCount.get(`${unit.sectionKey}::${d}`) ?? 0
      cost += dayLoad * 3
    }
    if (config.minimizeTeacherGaps) {
      const prevBusy = p > 1 && teacherBusy.has(`${unit.teacherId}::${d}::${p - 1}`)
      const nextBusy = p < lessonsPerDay && teacherBusy.has(`${unit.teacherId}::${d}::${p + 1}`)
      if (prevBusy || nextBusy) cost -= 4
    }
    return cost
  }

  function recordPlacedSoftCounts(unit: PlacementUnit, d: number, delta: number) {
    const k1 = `${unit.sectionKey}::${d}::${unit.subjectName}`
    sectionDaySubjects.set(k1, (sectionDaySubjects.get(k1) ?? 0) + delta)
    const k2 = `${unit.sectionKey}::${d}`
    sectionDayCount.set(k2, (sectionDayCount.get(k2) ?? 0) + delta * unit.duration)
  }

  // 4. Greedy + Bounded Backtracking with Forward-Checking
  const unplacedLessons: Array<{
    className: string
    sectionName: string
    subjectName: string
    teacherName: string
    duration: number
    reason: string
  }> = []

  const assignment: Array<PlacedUnitState | null> = new Array(orderedUnits.length).fill(null)
  let steps = 0
  const MAX_BACKTRACK_DEPTH = 4

  function tryPlaceRecursive(index: number, depth: number): boolean {
    if (index >= orderedUnits.length) return true
    steps += 1
    if (Date.now() > backtrackDeadline || depth > MAX_BACKTRACK_DEPTH) return false

    const unit = orderedUnits[index]
    const candidates = findCandidateSlots(unit)
    if (candidates.length === 0) return false

    candidates.sort(
      (a, b) => candidateHeuristicCost(unit, a.d, a.p) - candidateHeuristicCost(unit, b.d, b.p),
    )

    for (const cand of candidates.slice(0, 6)) {
      occupy(unit, cand.d, cand.p, cand.roomId, true)
      recordPlacedSoftCounts(unit, cand.d, 1)

      // Forward check: ensure next unit (if any) still has >= 1 candidate
      let forwardOk = true
      if (index + 1 < orderedUnits.length) {
        const nextUnit = orderedUnits[index + 1]
        if (findCandidateSlots(nextUnit).length === 0) forwardOk = false
      }

      if (forwardOk) {
        assignment[index] = {
          unit,
          dayIdx: cand.d,
          startPeriod: cand.p,
          roomId: cand.roomId,
          locked: false,
        }
        if (depth === 0 || tryPlaceRecursive(index + 1, depth + 1)) {
          return true
        }
        assignment[index] = null
      }

      recordPlacedSoftCounts(unit, cand.d, -1)
      occupy(unit, cand.d, cand.p, cand.roomId, false)
    }
    return false
  }

  for (let i = 0; i < orderedUnits.length; i += 1) {
    if (i % Math.max(1, Math.floor(orderedUnits.length / 8)) === 0) {
      const pct = 20 + Math.round((i / Math.max(1, orderedUnits.length)) * 45)
      postProgress('generating', Math.min(65, pct))
    }

    const unit = orderedUnits[i]
    const placed = tryPlaceRecursive(i, 0)
    if (placed && assignment[i]) {
      placedStates.push(assignment[i]!)
      continue
    }

    // Fallback: attempt direct placement ignoring forward check
    const directCandidates = findCandidateSlots(unit)
    if (directCandidates.length > 0) {
      directCandidates.sort(
        (a, b) => candidateHeuristicCost(unit, a.d, a.p) - candidateHeuristicCost(unit, b.d, b.p),
      )
      const chosen = directCandidates[0]
      occupy(unit, chosen.d, chosen.p, chosen.roomId, true)
      recordPlacedSoftCounts(unit, chosen.d, 1)
      placedStates.push({
        unit,
        dayIdx: chosen.d,
        startPeriod: chosen.p,
        roomId: chosen.roomId,
        locked: false,
      })
      continue
    }

    // Fallback: try freeing a single conflicting slot in the same section and relocating it
    let rescued = false
    if (Date.now() < backtrackDeadline) {
      for (let d = 0; d < numDays && !rescued; d += 1) {
        for (let p = 1; p <= lessonsPerDay - unit.duration + 1 && !rescued; p += 1) {
          // Only consider if teacher is free here
          let teacherFree = true
          for (let off = 0; off < unit.duration; off += 1) {
            if (
              teacherBusy.has(`${unit.teacherId}::${d}::${p + off}`) ||
              dutyBlocked.has(`${unit.teacherId}::${d}::${p + off}`)
            ) {
              teacherFree = false
              break
            }
          }
          if (!teacherFree) continue

          // Find blocking non-locked unit(s) in this section at (d, p)
          const blockerIdx = placedStates.findIndex(
            (st) =>
              !st.locked &&
              st.unit.sectionKey === unit.sectionKey &&
              st.dayIdx === d &&
              st.startPeriod <= p &&
              st.startPeriod + st.unit.duration - 1 >= p,
          )
          if (blockerIdx < 0) continue

          const blocker = placedStates[blockerIdx]
          occupy(blocker.unit, blocker.dayIdx, blocker.startPeriod, blocker.roomId, false)
          const altForBlocker = findCandidateSlots(blocker.unit).find(
            (c) => !(c.d === d && c.p === p),
          )
          const roomForUnit = unit.eligibleRoomIds.find((rId) => isPeriodBlockFree(unit, d, p, rId))

          if (altForBlocker && roomForUnit !== undefined) {
            occupy(blocker.unit, altForBlocker.d, altForBlocker.p, altForBlocker.roomId, true)
            blocker.dayIdx = altForBlocker.d
            blocker.startPeriod = altForBlocker.p
            blocker.roomId = altForBlocker.roomId

            occupy(unit, d, p, roomForUnit, true)
            placedStates.push({ unit, dayIdx: d, startPeriod: p, roomId: roomForUnit, locked: false })
            rescued = true
          } else {
            occupy(blocker.unit, blocker.dayIdx, blocker.startPeriod, blocker.roomId, true)
          }
        }
      }
    }

    if (!rescued) {
      const reason =
        unit.eligibleRoomIds.length === 0
          ? `No compatible room with capacity >= ${unit.sectionSize} available.`
          : `Teacher ${unit.teacherName} or section ${unit.className}-${unit.sectionName} had no conflict-free ${unit.duration === 2 ? 'double-period ' : ''}slot.`
      unplacedLessons.push({
        className: unit.className,
        sectionName: unit.sectionName,
        subjectName: unit.subjectName,
        teacherName: unit.teacherName,
        duration: unit.duration,
        reason,
      })
    }
  }

  // 5. Soft Constraint Scoring & Local-Search Optimization Pass
  postProgress('optimizing', 70)

  function computeSoftScores() {
    let subjectSpreadScore = 0
    let teacherGapScore = 0
    let dailyBalanceScore = 0

    // Group by section -> day -> periods
    const secDayPeriods = new Map<string, Array<{ p: number; subject: string }>>()
    const teacherDayPeriods = new Map<string, number[]>()

    for (const st of placedStates) {
      for (let off = 0; off < st.unit.duration; off += 1) {
        const p = st.startPeriod + off
        const sk = `${st.unit.sectionKey}::${st.dayIdx}`
        const sArr = secDayPeriods.get(sk) ?? []
        sArr.push({ p, subject: st.unit.subjectName })
        secDayPeriods.set(sk, sArr)

        const tk = `${st.unit.teacherId}::${st.dayIdx}`
        const tArr = teacherDayPeriods.get(tk) ?? []
        tArr.push(p)
        teacherDayPeriods.set(tk, tArr)
      }
    }

    if (config.spreadEvenly) {
      for (const list of secDayPeriods.values()) {
        list.sort((a, b) => a.p - b.p)
        const freq = new Map<string, number>()
        let runLen = 1
        for (let i = 0; i < list.length; i += 1) {
          const item = list[i]
          freq.set(item.subject, (freq.get(item.subject) ?? 0) + 1)
          if (i > 0 && list[i - 1].subject === item.subject && list[i - 1].p + 1 === item.p) {
            runLen += 1
            if (runLen > 2) subjectSpreadScore += 20 // >2 consecutive periods
          } else {
            runLen = 1
          }
        }
        for (const count of freq.values()) {
          if (count > 2) subjectSpreadScore += (count - 2) * 10
        }
      }
    }

    if (config.minimizeTeacherGaps) {
      for (const periods of teacherDayPeriods.values()) {
        if (periods.length <= 1) continue
        periods.sort((a, b) => a - b)
        const span = periods[periods.length - 1] - periods[0] + 1
        const gaps = Math.max(0, span - periods.length)
        teacherGapScore += gaps * 4
      }
    }

    if (config.balanceDailyLoad) {
      const secCounts = new Map<string, number[]>()
      for (let d = 0; d < numDays; d += 1) {
        for (const st of placedStates) {
          if (st.dayIdx !== d) continue
          const arr = secCounts.get(st.unit.sectionKey) ?? new Array(numDays).fill(0)
          arr[d] += st.unit.duration
          secCounts.set(st.unit.sectionKey, arr)
        }
      }
      for (const arr of secCounts.values()) {
        const avg = arr.reduce((a, b) => a + b, 0) / Math.max(1, numDays)
        for (const v of arr) dailyBalanceScore += Math.abs(v - avg)
      }
    }

    const total = Math.round(subjectSpreadScore + teacherGapScore + dailyBalanceScore)
    return {
      softPenaltyScore: total,
      teacherGapScore: Math.round(teacherGapScore),
      subjectSpreadScore: Math.round(subjectSpreadScore),
    }
  }

  let bestScore = computeSoftScores()
  const movableIndices = placedStates
    .map((st, idx) => (!st.locked && st.unit.duration === 1 ? idx : -1))
    .filter((idx) => idx >= 0)

  let iter = 0
  while (Date.now() < optimizeDeadline && movableIndices.length > 0 && iter < 600) {
    iter += 1
    if (iter % 150 === 0) {
      const optPct = 70 + Math.round(((Date.now() - backtrackDeadline) / Math.max(1, optimizeDeadline - backtrackDeadline)) * 20)
      postProgress('optimizing', Math.min(90, Math.max(70, optPct)))
    }

    const idxA = movableIndices[iter % movableIndices.length]
    const stA = placedStates[idxA]
    const origD = stA.dayIdx
    const origP = stA.startPeriod
    const origRoom = stA.roomId

    // Try moving stA to another free slot in the same section
    occupy(stA.unit, origD, origP, origRoom, false)
    const candidates = findCandidateSlots(stA.unit).filter((c) => !(c.d === origD && c.p === origP))

    let improved = false
    for (const cand of candidates.slice(0, 5)) {
      occupy(stA.unit, cand.d, cand.p, cand.roomId, true)
      stA.dayIdx = cand.d
      stA.startPeriod = cand.p
      stA.roomId = cand.roomId
      const nextScore = computeSoftScores()
      if (nextScore.softPenaltyScore < bestScore.softPenaltyScore) {
        bestScore = nextScore
        improved = true
        break
      }
      occupy(stA.unit, cand.d, cand.p, cand.roomId, false)
    }

    if (!improved) {
      stA.dayIdx = origD
      stA.startPeriod = origP
      stA.roomId = origRoom
      occupy(stA.unit, origD, origP, origRoom, true)
    }
  }

  postProgress('optimizing', 92)

  // Expand placed units into individual TimetableSlot records
  const generatedSlots = placedStates.flatMap((st) => {
    const roomObj = st.roomId ? roomById.get(st.roomId) : undefined
    const dayOfWeek = workingDays[st.dayIdx]
    const out = []
    for (let off = 0; off < st.unit.duration; off += 1) {
      const period = st.startPeriod + off
      const pt = periodTimeMap.get(period) ?? { period, startTime: '08:00', endTime: '08:40' }
      out.push({
        classId: st.unit.classId || undefined,
        sectionId: st.unit.sectionId || undefined,
        subjectId: st.unit.subjectId || undefined,
        roomId: roomObj?.id || undefined,
        isLocked: st.locked,
        class: st.unit.className,
        section: st.unit.sectionName,
        dayOfWeek,
        period,
        startTime: pt.startTime,
        endTime: pt.endTime,
        subject: st.unit.subjectName,
        teacherId: st.unit.teacherId,
        teacherName: st.unit.teacherName,
        room: roomObj?.label || undefined,
      })
    }
    return out
  })

  const placedPeriodCount = generatedSlots.length
  const unplacedPeriodCount = unplacedLessons.reduce((sum, u) => sum + u.duration, 0)

  return {
    placedSlots: generatedSlots,
    unplacedLessons,
    qualitySummary: {
      totalRequired,
      placedCount: placedPeriodCount,
      unplacedCount: unplacedPeriodCount,
      hardViolations: 0,
      ...bestScore,
    },
  }
}

try {
  const result = runSolver(workerData as SolverInputSnapshot)
  parentPort?.postMessage({ type: 'done', result })
} catch (err) {
  parentPort?.postMessage({
    type: 'error',
    error: err instanceof Error ? err.message : String(err),
  })
}
