/**
 * Automated End-to-End API Verification Script for Timetable, Substitution & Student DP Sync.
 * Non-destructive: works inside a temporary Draft version & cleans up all created test records.
 *
 * Usage:
 *   node scripts/verifyTimetableE2E.mjs
 */
import { createRequire } from 'module'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRoot = path.resolve(__dirname, '..')
const require = createRequire(path.join(backendRoot, 'package.json'))
const dotenv = require('dotenv')
const mongoose = require('mongoose')

dotenv.config({ path: path.join(backendRoot, '.env') })

const API_BASE = (
  process.env.VERIFY_API_BASE_URL ||
  `http://127.0.0.1:${process.env.PORT || 5001}${process.env.API_PREFIX || '/api'}`
).replace(/\/$/, '')

const DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const results = []
const cleanup = {
  versionIds: new Set(),
  slotIds: new Set(),
  jobIds: new Set(),
  subRequestIds: new Set(),
}

function record(section, name, passed, details) {
  results.push({ section, name, passed: Boolean(passed), details })
}

async function apiRequest(endpoint, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = { raw: text }
  }
  return { status: res.status, ok: res.ok, json }
}

async function login(email, password) {
  const res = await apiRequest('/auth/login', {
    method: 'POST',
    body: { email, password },
  })
  if (!res.ok || !res.json?.data?.token) {
    throw new Error(`Login failed for ${email}: HTTP ${res.status} ${JSON.stringify(res.json)}`)
  }
  return res.json.data
}

function localYmd(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function nextDateForDayName(dayName) {
  const norm = String(dayName || '').trim().toLowerCase()
  const today = new Date()
  for (let offset = 0; offset < 14; offset += 1) {
    const candidate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)
    const idx = candidate.getDay()
    if (DAYS_FULL[idx].toLowerCase() === norm || DAYS_SHORT[idx].toLowerCase() === norm) {
      return localYmd(candidate)
    }
  }
  return localYmd(today)
}

function dayNameVariantsMatch(a, b) {
  const x = String(a || '').trim().toLowerCase()
  const y = String(b || '').trim().toLowerCase()
  return x === y || x.slice(0, 3) === y.slice(0, 3)
}

async function run() {
  console.log(`\nRunning Timetable & DP E2E Verification against: ${API_BASE}\n`)

  let adminToken = ''
  let teacherToken = ''
  let studentToken = ''

  try {
    // ── Auth Logins ────────────────────────────────────────────────────────────
    const [adminAuth, teacherAuth, studentAuth] = await Promise.all([
      login('admin@mbw.in', 'Admin@123'),
      login('dileep.kumar@school.edu', 'Teacher@123'),
      login('student@mbw.in', 'Student@123'),
    ])
    adminToken = adminAuth.token
    teacherToken = teacherAuth.token
    studentToken = studentAuth.token
    record('Auth', 'Admin, Teacher & Student login', true, 'All 3 roles authenticated')

    // ── 1. Setup & Readiness ───────────────────────────────────────────────────
    const yearRes = await apiRequest('/academics/years/current', { token: adminToken })
    const currentYear = yearRes.json?.data
    record(
      '1. Setup & Readiness',
      'Current Academic Year exists',
      yearRes.ok && Boolean(currentYear?.id),
      currentYear ? `${currentYear.id} (${currentYear.label || currentYear.name || 'active'})` : `HTTP ${yearRes.status}`,
    )

    const bellRes = await apiRequest('/academics/bell-schedules?limit=50', { token: adminToken })
    const bellList = bellRes.json?.data?.data || bellRes.json?.data || []
    const activeBell =
      bellList.find((b) => currentYear?.id && b.academicYearId === currentYear.id) || bellList[0]
    record(
      '1. Setup & Readiness',
      'BellSchedule exists for active Academic Year',
      bellRes.ok && Boolean(activeBell) && Number(activeBell?.lessonsPerDay) > 0,
      activeBell
        ? `${activeBell.name || activeBell.id} (${activeBell.lessonsPerDay ?? (activeBell.periods || []).length} lessons/day, year=${activeBell.academicYearId})`
        : 'No BellSchedule found',
    )

    const readyRes = await apiRequest('/academics/timetable/validate-readiness', {
      method: 'POST',
      token: adminToken,
      body: currentYear?.id ? { academicYearId: currentYear.id } : {},
    })
    const readiness = readyRes.json?.data || {}
    const blockers = Array.isArray(readiness.blockers) ? readiness.blockers : []
    const warnings = Array.isArray(readiness.warnings) ? readiness.warnings : []
    record(
      '1. Setup & Readiness',
      'POST /academics/timetable/validate-readiness',
      readyRes.ok && typeof readiness.status === 'string',
      `status=${readiness.status}, blockers=${blockers.length}, warnings=${warnings.length}`,
    )
    if (blockers.length || warnings.length) {
      console.log('  Readiness details:', JSON.stringify({ status: readiness.status, blockers, warnings }))
    }

    // ── 2. Phase 1: Versioning & Conflict Engine ───────────────────────────────
    const versionsRes = await apiRequest('/academics/timetable/versions', { token: adminToken })
    const versions = Array.isArray(versionsRes.json?.data) ? versionsRes.json.data : []
    const activeVersion =
      versions.find((v) => v.status === 'active') ||
      versions.find((v) => v.status === 'published') ||
      versions[0]

    record(
      '2. Phase 1 Versioning',
      'Fetch active TimetableVersion',
      versionsRes.ok && Boolean(activeVersion?.id),
      activeVersion ? `${activeVersion.id} (${activeVersion.name}, ${activeVersion.status})` : 'No version found',
    )

    let draftVersion = null
    if (activeVersion) {
      const draftRes = await apiRequest('/academics/timetable/versions', {
        method: 'POST',
        token: adminToken,
        body: {
          name: `E2E Temp Draft ${Date.now()}`,
          academicYearId: activeVersion.academicYearId || currentYear?.id,
          sourceVersionId: activeVersion.id,
        },
      })
      draftVersion = draftRes.json?.data
      if (draftVersion?.id) cleanup.versionIds.add(draftVersion.id)
    }

    // Fetch existing slots in draft version + classes + staff + rooms to test conflict + locked slot
    const [draftSlotsRes, classesRes, staffRes, roomsRes] = await Promise.all([
      apiRequest(`/academics/timetable?timetableVersionId=${draftVersion?.id || ''}&limit=500`, { token: adminToken }),
      apiRequest('/school/classes?limit=50', { token: adminToken }),
      apiRequest('/school/staff?limit=100', { token: adminToken }),
      apiRequest('/school/rooms?limit=100', { token: adminToken }),
    ])
    const draftSlots = draftSlotsRes.json?.data?.data || []
    if (activeVersion) {
      record(
        '2. Phase 1 Versioning',
        'Clone active version to new Draft',
        Boolean(draftVersion?.id) && draftVersion?.status === 'draft',
        draftVersion
          ? `Draft ${draftVersion.id} created (clonedSlots=${draftSlots.length})`
          : 'Draft creation failed',
      )
    }
    const classes = classesRes.json?.data?.data || []
    const staffList = staffRes.json?.data?.data || []
    const rooms = roomsRes.json?.data?.data || []

    // Find a valid working day and period from bell schedule
    const BELL_DAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    const workingDays = Array.isArray(activeBell?.workingDays) && activeBell.workingDays.length === 7
      ? activeBell.workingDays
          .map((enabled, idx) => (enabled ? BELL_DAY_NAMES[idx] : null))
          .filter(Boolean)
      : ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    const lessonsCount = Number(activeBell?.lessonsPerDay) || 6
    const teachingPeriods = Array.isArray(activeBell?.periods) && activeBell.periods.length
      ? activeBell.periods.filter((p) => !p.isBreak && p.type !== 'break')
      : Array.from({ length: lessonsCount }, (_, i) => ({
          periodNumber: i + 1,
          startTime: `${String(8 + i).padStart(2, '0')}:00`,
          endTime: `${String(8 + i).padStart(2, '0')}:45`,
        }))

    let baseSlot = draftSlots[0] || null
    if (!baseSlot && draftVersion && classes.length && staffList.length) {
      // Seed a temporary slot inside the draft first so conflict can be verified
      const firstClass = classes[0]
      const firstSec = firstClass.sections?.[0]
      const p1 = teachingPeriods[0] || { periodNumber: 1, startTime: '09:00', endTime: '09:45' }
      const seedRes = await apiRequest('/academics/timetable', {
        method: 'POST',
        token: adminToken,
        body: {
          timetableVersionId: draftVersion.id,
          academicYearId: draftVersion.academicYearId,
          class: firstClass.gradeLabel || firstClass.name || '10',
          section: firstSec?.name || 'A',
          dayOfWeek: workingDays[0],
          period: p1.periodNumber || 1,
          startTime: p1.startTime || '09:00',
          endTime: p1.endTime || '09:45',
          subject: 'Mathematics',
          teacherId: staffList[0].id,
          room: rooms[0]?.number || rooms[0]?.name || 'Room 101',
          ignoreDutyWarning: true,
        },
      })
      if (seedRes.ok && seedRes.json?.data?.id) {
        baseSlot = seedRes.json.data
        cleanup.slotIds.add(baseSlot.id)
      }
    }

    if (draftVersion && baseSlot) {
      // Choose a different class-section so it isolates TEACHER/ROOM conflict rather than class-section overlap
      let altClass = baseSlot.class
      let altSection = 'Z9'
      for (const c of classes) {
        const cLabel = c.gradeLabel || c.name
        for (const s of c.sections || []) {
          if (cLabel !== baseSlot.class || s.name !== baseSlot.section) {
            altClass = cLabel
            altSection = s.name
            break
          }
        }
        if (altSection !== 'Z9') break
      }

      const conflictRes = await apiRequest('/academics/timetable', {
        method: 'POST',
        token: adminToken,
        body: {
          timetableVersionId: draftVersion.id,
          academicYearId: draftVersion.academicYearId,
          class: altClass,
          section: altSection,
          dayOfWeek: baseSlot.dayOfWeek,
          period: baseSlot.period,
          startTime: baseSlot.startTime,
          endTime: baseSlot.endTime,
          subject: baseSlot.subject || 'Science',
          teacherId: baseSlot.teacherId,
          room: baseSlot.room,
          ignoreDutyWarning: true,
        },
      })
      const blocked = conflictRes.status === 409 || conflictRes.status === 400
      record(
        '2. Phase 1 Versioning',
        'Conflicting slot rejected (409/400)',
        blocked,
        `HTTP ${conflictRes.status}: ${conflictRes.json?.message || ''}`,
      )

      // Pick a free slot (unused class-section / teacher / day / period) for a locked slot
      let lockedPayload = null
      const freeTeacher =
        staffList.find((st) => st.id !== baseSlot.teacherId) || staffList[0]
      for (const day of workingDays) {
        for (const p of teachingPeriods.length ? teachingPeriods : [{ periodNumber: 6, startTime: '14:00', endTime: '14:45' }]) {
          const pNum = Number(p.periodNumber || p.period || 1)
          const busyTeacher = draftSlots.some(
            (s) => dayNameVariantsMatch(s.dayOfWeek, day) && Number(s.period) === pNum && s.teacherId === freeTeacher.id,
          )
          const busyClass = draftSlots.some(
            (s) =>
              dayNameVariantsMatch(s.dayOfWeek, day) &&
              Number(s.period) === pNum &&
              s.class === baseSlot.class &&
              s.section === baseSlot.section,
          )
          if (!busyTeacher && !busyClass) {
            lockedPayload = {
              timetableVersionId: draftVersion.id,
              academicYearId: draftVersion.academicYearId,
              class: baseSlot.class,
              section: baseSlot.section,
              dayOfWeek: day,
              period: pNum,
              startTime: p.startTime || '14:00',
              endTime: p.endTime || '14:45',
              subject: baseSlot.subject || 'Mathematics',
              teacherId: freeTeacher.id,
              isLocked: true,
              ignoreDutyWarning: true,
            }
            break
          }
        }
        if (lockedPayload) break
      }

      if (lockedPayload) {
        const lockRes = await apiRequest('/academics/timetable', {
          method: 'POST',
          token: adminToken,
          body: lockedPayload,
        })
        const createdSlot = lockRes.json?.data
        if (createdSlot?.id) cleanup.slotIds.add(createdSlot.id)
        record(
          '2. Phase 1 Versioning',
          'Add valid locked slot (isLocked: true -> 201)',
          lockRes.status === 201 && Boolean(createdSlot?.isLocked),
          lockRes.status === 201 ? `Slot ${createdSlot.id} (${lockedPayload.dayOfWeek} P${lockedPayload.period})` : `HTTP ${lockRes.status}: ${lockRes.json?.message}`,
        )
      } else {
        record('2. Phase 1 Versioning', 'Add valid locked slot (isLocked: true -> 201)', false, 'Could not find an unoccupied teacher/class slot in draft')
      }

      const auditRes = await apiRequest(`/academics/timetable/versions/${draftVersion.id}/audit`, {
        token: adminToken,
      })
      const auditLogs = Array.isArray(auditRes.json?.data) ? auditRes.json.data : []
      record(
        '2. Phase 1 Versioning',
        'GET /academics/timetable/versions/:id/audit',
        auditRes.ok && auditLogs.length > 0,
        `${auditLogs.length} audit entry(s) returned`,
      )
    }

    // ── 3. Phase 2: Role Views & Analytics ─────────────────────────────────────
    const analyticsRes = await apiRequest('/academics/timetable/analytics', { token: adminToken })
    record(
      '3. Phase 2 Views & Analytics',
      'GET /academics/timetable/analytics',
      analyticsRes.ok && analyticsRes.json?.data !== undefined,
      analyticsRes.ok ? `totalScheduledSlots=${analyticsRes.json?.data?.summary?.totalScheduledSlots ?? '?'}` : `HTTP ${analyticsRes.status}`,
    )

    const [tMy, tToday, sMy, sToday] = await Promise.all([
      apiRequest('/academics/timetable/my', { token: teacherToken }),
      apiRequest('/academics/timetable/today', { token: teacherToken }),
      apiRequest('/academics/timetable/my', { token: studentToken }),
      apiRequest('/academics/timetable/today', { token: studentToken }),
    ])
    record(
      '3. Phase 2 Views & Analytics',
      'Teacher /my and /today',
      tMy.ok && tToday.ok,
      `/my=${(tMy.json?.data?.slots || []).length} slots, /today=${(tToday.json?.data?.lessons || []).length} lessons`,
    )
    record(
      '3. Phase 2 Views & Analytics',
      'Student /my and /today',
      sMy.ok && sToday.ok,
      `/my=${(sMy.json?.data?.slots || []).length} slots, /today=${(sToday.json?.data?.lessons || []).length} lessons`,
    )

    // ── 4. Phase 3: Auto-Generator ─────────────────────────────────────────────
    if (readiness.status === 'blocked') {
      record(
        '4. Phase 3 Auto-Generator',
        'POST /academics/timetable/generate',
        false,
        `Skipped because readiness is blocked: ${JSON.stringify(blockers)}`,
      )
    } else {
      const genRes = await apiRequest('/academics/timetable/generate', {
        method: 'POST',
        token: adminToken,
        body: {
          academicYearId: currentYear?.id,
          timeLimitMs: 5000,
        },
      })
      const job = genRes.json?.data
      if (job?.id) cleanup.jobIds.add(job.id)
      if (job?.targetVersionId) cleanup.versionIds.add(job.targetVersionId)

      let finalJob = job
      if (genRes.ok && job?.id) {
        const deadline = Date.now() + 25_000
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 700))
          const poll = await apiRequest(`/academics/timetable/generation-jobs/${job.id}`, {
            token: adminToken,
          })
          finalJob = poll.json?.data || finalJob
          if (finalJob?.targetVersionId) cleanup.versionIds.add(finalJob.targetVersionId)
          if (['completed', 'failed', 'blocked', 'cancelled'].includes(finalJob?.status)) {
            break
          }
        }
      }

      const genPassed =
        genRes.status === 202 &&
        finalJob?.status === 'completed' &&
        Boolean(finalJob?.targetVersionId)
      record(
        '4. Phase 3 Auto-Generator',
        'Async generate -> poll -> Draft created',
        genPassed,
        finalJob
          ? `job=${finalJob.id}, status=${finalJob.status}, targetVersion=${finalJob.targetVersionId}, placed=${finalJob.qualitySummary?.placedCount ?? '?'}/${finalJob.qualitySummary?.totalRequired ?? '?'}`
          : `HTTP ${genRes.status}: ${genRes.json?.message || ''}`,
      )
    }

    // ── 5. Phase 4: Substitution Engine ────────────────────────────────────────
    const todayStr = localYmd(new Date())
    const todaySubsRes = await apiRequest(`/academics/substitutions?date=${todayStr}`, {
      token: adminToken,
    })
    record(
      '5. Phase 4 Substitution',
      `GET /academics/substitutions?date=${todayStr}`,
      todaySubsRes.ok && Array.isArray(todaySubsRes.json?.data?.requests),
      todaySubsRes.ok ? `requests=${todaySubsRes.json.data.requests.length}` : `HTTP ${todaySubsRes.status}`,
    )

    // Pick an active slot teacher so manual absence generates cover requests
    const activeSlotsRes = await apiRequest('/academics/timetable?limit=200', { token: adminToken })
    const activeSlots = activeSlotsRes.json?.data?.data || []
    const todayDayName = DAYS_FULL[new Date().getDay()]
    const slotForToday = activeSlots.find((s) => dayNameVariantsMatch(s.dayOfWeek, todayDayName))
    const targetSlot = slotForToday || activeSlots[0]

    if (!targetSlot?.teacherId) {
      record(
        '5. Phase 4 Substitution',
        'POST /academics/substitutions/manual & GET /:id/candidates',
        false,
        'No active timetable slots found to trigger manual absence cover request',
      )
    } else {
      const targetDate = slotForToday ? todayStr : nextDateForDayName(targetSlot.dayOfWeek)
      const existingOnDateRes = await apiRequest(`/academics/substitutions?date=${targetDate}`, {
        token: adminToken,
      })
      const preExistingIds = new Set(
        (existingOnDateRes.json?.data?.requests || []).map((r) => r.id),
      )

      const manualRes = await apiRequest('/academics/substitutions/manual', {
        method: 'POST',
        token: adminToken,
        body: {
          teacherId: targetSlot.teacherId,
          date: targetDate,
          periods: [targetSlot.period],
          notes: 'E2E automated verification test absence',
        },
      })
      const createdReqs = manualRes.json?.data?.requests || []
      for (const reqDoc of createdReqs) {
        if (reqDoc?.id && !preExistingIds.has(reqDoc.id)) {
          cleanup.subRequestIds.add(reqDoc.id)
        }
      }

      const testSub = createdReqs[0]
      let candRes = null
      if (testSub?.id) {
        candRes = await apiRequest(`/academics/substitutions/${testSub.id}/candidates`, {
          token: adminToken,
        })
      }
      const candidates = candRes?.json?.data?.candidates || []
      const hasScoresAndReasons =
        candidates.length > 0 &&
        candidates.every((c) => typeof c.score === 'number' && Array.isArray(c.reasons))
      record(
        '5. Phase 4 Substitution',
        'Manual absence -> ranked candidates with scores/reasons',
        manualRes.ok && Boolean(candRes?.ok) && hasScoresAndReasons,
        testSub
          ? `date=${targetDate} (${targetSlot.dayOfWeek} P${targetSlot.period}), sub=${testSub.id}, candidates=${candidates.length}, top=${candidates[0]?.teacherName ?? 'none'} (score=${candidates[0]?.score ?? '?'})`
          : `HTTP ${manualRes.status}: ${manualRes.json?.message || ''}`,
      )
    }

    // ── 6. Student DP Sync ─────────────────────────────────────────────────────
    const [studentsListRes, studentMeRes, dileepProfileLookup] = await Promise.all([
      apiRequest('/school/students?limit=50', { token: adminToken }),
      apiRequest('/auth/me', { token: studentToken }),
      apiRequest('/school/students?search=chintaladileep968@gmail.com', { token: adminToken }),
    ])
    const listedStudents = studentsListRes.json?.data?.data || []
    const allHaveAvatarKey =
      listedStudents.length > 0 && listedStudents.every((s) => Object.prototype.hasOwnProperty.call(s, 'avatarUrl'))
    const dileepRow = (dileepProfileLookup.json?.data?.data || [])[0]
    const dileepHasUrl = Boolean(dileepRow?.avatarUrl && String(dileepRow.avatarUrl).includes('/uploads/'))

    record(
      '6. Student DP Sync',
      'GET /school/students returns avatarUrl field (+ uploaded DP)',
      studentsListRes.ok && allHaveAvatarKey && dileepHasUrl,
      `listed=${listedStudents.length}, hasKey=${allHaveAvatarKey}, dileepAvatar=${dileepRow?.avatarUrl || 'missing'}`,
    )

    // Verify /auth/me returns valid user + avatarUrl works cleanly when set on Dileep or student user
    const meUser = studentMeRes.json?.data
    const adminMeRes = await apiRequest('/auth/me', { token: adminToken })
    const adminMeUser = adminMeRes.json?.data
    record(
      '6. Student DP Sync',
      'GET /auth/me returns user profile cleanly',
      studentMeRes.ok && Boolean(meUser?.id) && adminMeRes.ok && !adminMeUser?.avatarUrl,
      `student=${meUser?.email} (avatarUrl=${meUser?.avatarUrl ?? 'null'}), admin=${adminMeUser?.email} (avatarUrl=${adminMeUser?.avatarUrl ?? 'null'})`,
    )
  } finally {
    // ── Cleanup temporary test records directly by exact created IDs ───────────
    if (
      cleanup.versionIds.size > 0 ||
      cleanup.slotIds.size > 0 ||
      cleanup.jobIds.size > 0 ||
      cleanup.subRequestIds.size > 0
    ) {
      try {
        await mongoose.connect(process.env.MONGODB_URI)
        const db = mongoose.connection.db
        const vIds = [...cleanup.versionIds]
        const sIds = [...cleanup.slotIds]
        const jIds = [...cleanup.jobIds]
        const subIds = [...cleanup.subRequestIds]

        if (vIds.length) {
          await db.collection('timetable').deleteMany({ timetableVersionId: { $in: vIds } })
          await db.collection('timetable_audit_logs').deleteMany({ timetableVersionId: { $in: vIds } })
          await db.collection('timetable_versions').deleteMany({ id: { $in: vIds } })
        }
        if (sIds.length) {
          await db.collection('timetable').deleteMany({ id: { $in: sIds } })
          await db.collection('timetable_audit_logs').deleteMany({ entityId: { $in: sIds } })
        }
        if (jIds.length) {
          await db.collection('timetable_generation_jobs').deleteMany({ id: { $in: jIds } })
        }
        if (subIds.length) {
          await db.collection('substitution_delivery_records').deleteMany({ substitutionRequestId: { $in: subIds } })
          await db.collection('substitution_requests').deleteMany({ id: { $in: subIds } })
        }
        await mongoose.disconnect()
        console.log(
          `\nCleaned up temporary test data: versions=${vIds.length}, slots=${sIds.length}, jobs=${jIds.length}, substitutions=${subIds.length}`,
        )
      } catch (cleanupErr) {
        console.error('Cleanup warning:', cleanupErr)
      }
    }
  }

  // ── Print Summary Table ──────────────────────────────────────────────────────
  console.log('\n==================== E2E VERIFICATION SUMMARY ====================')
  let failures = 0
  for (const r of results) {
    const icon = r.passed ? '✅ PASS' : '❌ FAIL'
    if (!r.passed) failures += 1
    console.log(`${icon} | ${r.section.padEnd(28)} | ${r.name} -> ${r.details}`)
  }
  console.log('==================================================================')
  console.log(`Total: ${results.length}, Passed: ${results.length - failures}, Failed: ${failures}\n`)
  process.exit(failures > 0 ? 1 : 0)
}

run().catch((err) => {
  console.error('Fatal verification error:', err)
  process.exit(1)
})
