import 'dotenv/config'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

const TENANT_ID = 'tenant-001'
const SCHOOL_ID = 'school-001'
const SCHOOL_NAME = 'MBW International School'
const ACTIVE_ACADEMIC_YEAR_ID = 'ay-9cf7fa19'

const TEACHER_PERMISSIONS = [
  'dashboard.read', 'dashboard.create', 'dashboard.update', 'dashboard.export',
  'student.read', 'student.create', 'student.update', 'student.export',
  'attendance.read', 'attendance.create', 'attendance.update', 'attendance.export',
  'homework.read', 'homework.create', 'homework.update', 'homework.export',
  'assignment.read', 'assignment.create', 'assignment.update', 'assignment.export',
  'exams.read', 'exams.create', 'exams.update', 'exams.export',
  'results.read', 'results.create', 'results.update', 'results.export',
  'lms.read', 'lms.create', 'lms.update', 'lms.export',
  'timetable.read', 'timetable.create', 'timetable.update', 'timetable.export',
  'calendar.read', 'calendar.create', 'calendar.update', 'calendar.export',
  'profile.read', 'profile.create', 'profile.update', 'profile.export',
]

export const CANONICAL_FACULTY = [
  {
    staffId: 'stf-001',
    userId: 'user-teacher',
    employeeId: 'EMP-001',
    firstName: 'Dileep',
    lastName: 'Kumar',
    fullName: 'Dileep Kumar',
    email: 'dileep.kumar@school.edu',
    phone: '+91 98765 33101',
    department: 'Academics',
    designation: 'Senior Teacher — Mathematics',
    qualification: 'M.Sc Mathematics, B.Ed',
    gender: 'male',
    joiningDate: '2024-04-23T00:00:00.000Z',
    address: '12 Vidya Nagar',
    subjects: ['Mathematics'],
    salary: 58000,
  },
  {
    staffId: 'stf-002',
    userId: 'user-faculty-manoj',
    employeeId: 'EMP-002',
    firstName: 'Manoj',
    lastName: 'Kumar',
    fullName: 'Manoj Kumar',
    email: 'manoj.kumar@school.edu',
    phone: '+91 98765 33102',
    department: 'Academics',
    designation: 'Senior Teacher — Science',
    qualification: 'M.Sc Physics, B.Ed',
    gender: 'male',
    joiningDate: '2024-06-15T00:00:00.000Z',
    address: '34 Indiranagar',
    subjects: ['Science', 'Physics'],
    salary: 56000,
  },
  {
    staffId: 'stf-fac-azeem',
    userId: 'user-faculty-azeem',
    employeeId: 'EMP-013',
    firstName: 'Azeem',
    lastName: '',
    fullName: 'Azeem',
    email: 'azeem@school.edu',
    phone: '+91 98765 33113',
    department: 'Academics',
    designation: 'Teacher — Physics',
    qualification: 'M.Sc Physics, B.Ed',
    gender: 'male',
    joiningDate: '2024-08-01T00:00:00.000Z',
    address: '18 Jayanagar',
    subjects: ['Physics'],
    salary: 52000,
  },
  {
    staffId: 'stf-fac-anand',
    userId: 'user-faculty-anand',
    employeeId: 'EMP-014',
    firstName: 'Anand',
    lastName: '',
    fullName: 'Anand',
    email: 'anand@school.edu',
    phone: '+91 98765 33114',
    department: 'Academics',
    designation: 'Teacher — Chemistry',
    qualification: 'M.Sc Chemistry, B.Ed',
    gender: 'male',
    joiningDate: '2024-09-10T00:00:00.000Z',
    address: '27 Rajajinagar',
    subjects: ['Chemistry'],
    salary: 51000,
  },
  {
    staffId: 'stf-fac-bhaskar',
    userId: 'user-faculty-bhaskar',
    employeeId: 'EMP-015',
    firstName: 'Bhaskar',
    lastName: '',
    fullName: 'Bhaskar',
    email: 'bhaskar@school.edu',
    phone: '+91 98765 33115',
    department: 'Academics',
    designation: 'Teacher — Computer Science',
    qualification: 'M.Tech Computer Science, B.Ed',
    gender: 'male',
    joiningDate: '2024-11-05T00:00:00.000Z',
    address: '44 HSR Layout',
    subjects: ['Computer Science'],
    salary: 54000,
  },
  {
    staffId: 'stf-fac-samuel',
    userId: 'user-faculty-samuel',
    employeeId: 'EMP-005',
    firstName: 'Samuel',
    lastName: '',
    fullName: 'Samuel',
    email: 'samuel@school.edu',
    phone: '+91 98765 33105',
    department: 'Academics',
    designation: 'Teacher — History & Sports',
    qualification: 'M.A History, B.P.Ed',
    gender: 'male',
    joiningDate: '2025-01-15T00:00:00.000Z',
    address: '90 Whitefield',
    subjects: ['History', 'Physical Education'],
    salary: 48000,
  },
  {
    staffId: 'stf-fac-bharathi',
    userId: 'user-faculty-bharathi',
    employeeId: 'EMP-017',
    firstName: 'Bharathi',
    lastName: '',
    fullName: 'Bharathi',
    email: 'bharathi@school.edu',
    phone: '+91 98765 33117',
    department: 'Academics',
    designation: 'Teacher — English',
    qualification: 'M.A English, B.Ed',
    gender: 'female',
    joiningDate: '2024-07-01T00:00:00.000Z',
    address: '21 Malleswaram',
    subjects: ['English'],
    salary: 53000,
  },
  {
    staffId: 'stf-fac-janu',
    userId: 'user-faculty-janu',
    employeeId: 'EMP-018',
    firstName: 'Janu',
    lastName: '',
    fullName: 'Janu',
    email: 'janu@school.edu',
    phone: '+91 98765 33118',
    department: 'Academics',
    designation: 'Teacher — Biology',
    qualification: 'M.Sc Biology, B.Ed',
    gender: 'female',
    joiningDate: '2024-10-12T00:00:00.000Z',
    address: '63 Sadashivanagar',
    subjects: ['Biology', 'Hindi'],
    salary: 52000,
  },
]

const FACULTY_BY_ID = new Map(CANONICAL_FACULTY.map((f) => [f.staffId, f]))

const OLD_STAFF_ID_REMAP = {
  'stf-001': 'stf-001',
  'stf-002': 'stf-002',
  'stf-005': 'stf-fac-samuel',
  'stf-d5159ec4': 'stf-fac-azeem',
  'stf-8d1055a1': 'stf-fac-bhaskar',
  'sta-fe8e178e': 'stf-fac-anand',
  'stf-011': 'stf-fac-bharathi',
}

const OLD_NAME_REMAP = {
  'john teacher': 'stf-001',
  'priya nair': 'stf-002',
  'ravi kumar': 'stf-fac-samuel',
  'demo staff': 'stf-fac-azeem',
  'demo1 raju': 'stf-fac-bhaskar',
  'manikanta uppathala': 'stf-fac-anand',
  'arun patel': 'stf-001',
  'anita rao': 'stf-fac-bharathi',
  'anita r.': 'stf-fac-bharathi',
  'vikram singh': 'stf-fac-azeem',
  'vikram s.': 'stf-fac-azeem',
  'meera kulkarni': 'stf-fac-janu',
  'meera k.': 'stf-fac-janu',
}

const BELL_PERIODS = [
  { period: 1, startTime: '08:00', endTime: '08:45' },
  { period: 2, startTime: '08:50', endTime: '09:35' },
  { period: 3, startTime: '09:50', endTime: '10:35' },
  { period: 4, startTime: '10:40', endTime: '11:25' },
  { period: 5, startTime: '11:40', endTime: '12:25' },
  { period: 6, startTime: '12:30', endTime: '13:15' },
]

// Conflict-free weekly schedule template across all 6 working days (Mon-Sat, including Thursday)
// for Class 10-A and Class 10-B using all 8 canonical teachers with zero teacher/room collisions.
const SECTION_A_TEMPLATES = {
  monday: [
    { period: 1, subject: 'Computer Science', staffId: 'stf-fac-bhaskar', room: 'Lab-3' },
    { period: 2, subject: 'Mathematics', staffId: 'stf-001', room: '101' },
    { period: 3, subject: 'Physics', staffId: 'stf-fac-azeem', room: 'PHY-LAB · Physics Lab', roomId: 'room-604082c3' },
    { period: 4, subject: 'Chemistry', staffId: 'stf-fac-anand', room: 'Lab-2' },
    { period: 5, subject: 'English', staffId: 'stf-fac-bharathi', room: '101' },
    { period: 6, subject: 'Biology', staffId: 'stf-fac-janu', room: '101' },
  ],
  tuesday: [
    { period: 1, subject: 'English', staffId: 'stf-fac-bharathi', room: '101' },
    { period: 2, subject: 'Mathematics', staffId: 'stf-001', room: 'MATH-LAB · Math Lab', roomId: 'room-c2840541' },
    { period: 3, subject: 'Science', staffId: 'stf-002', room: '101' },
    { period: 4, subject: 'History', staffId: 'stf-fac-samuel', room: '101' },
    { period: 5, subject: 'Chemistry', staffId: 'stf-fac-anand', room: 'Lab-2' },
    { period: 6, subject: 'Computer Science', staffId: 'stf-fac-bhaskar', room: 'Lab-3' },
  ],
  wednesday: [
    { period: 1, subject: 'Physics', staffId: 'stf-fac-azeem', room: 'PHY-LAB · Physics Lab', roomId: 'room-604082c3' },
    { period: 2, subject: 'English', staffId: 'stf-fac-bharathi', room: '101' },
    { period: 3, subject: 'Biology', staffId: 'stf-fac-janu', room: '101' },
    { period: 4, subject: 'Mathematics', staffId: 'stf-001', room: '101' },
    { period: 5, subject: 'Science', staffId: 'stf-002', room: '101' },
    { period: 6, subject: 'Physical Education', staffId: 'stf-fac-samuel', room: 'Ground' },
  ],
  thursday: [
    { period: 1, subject: 'Mathematics', staffId: 'stf-001', room: 'MATH-LAB · Math Lab', roomId: 'room-c2840541' },
    { period: 2, subject: 'Biology', staffId: 'stf-fac-janu', room: '101' },
    { period: 3, subject: 'Computer Science', staffId: 'stf-fac-bhaskar', room: 'Lab-3' },
    { period: 4, subject: 'Physics', staffId: 'stf-fac-azeem', room: '101' },
    { period: 5, subject: 'English', staffId: 'stf-fac-bharathi', room: '101' },
    { period: 6, subject: 'Chemistry', staffId: 'stf-fac-anand', room: 'Lab-2' },
  ],
  friday: [
    { period: 1, subject: 'History', staffId: 'stf-fac-samuel', room: '101' },
    { period: 2, subject: 'Chemistry', staffId: 'stf-fac-anand', room: 'Lab-2' },
    { period: 3, subject: 'Science', staffId: 'stf-002', room: '101' },
    { period: 4, subject: 'English', staffId: 'stf-fac-bharathi', room: '101' },
    { period: 5, subject: 'Mathematics', staffId: 'stf-001', room: '101' },
    { period: 6, subject: 'Physics', staffId: 'stf-fac-azeem', room: 'PHY-LAB · Physics Lab', roomId: 'room-604082c3' },
  ],
  saturday: [
    { period: 1, subject: 'Mathematics', staffId: 'stf-001', room: '101' },
    { period: 2, subject: 'Science', staffId: 'stf-002', room: '101' },
    { period: 3, subject: 'Biology', staffId: 'stf-fac-janu', room: '101' },
    { period: 4, subject: 'Computer Science', staffId: 'stf-fac-bhaskar', room: 'Lab-3' },
  ],
}

// Note: Section B intentionally avoids same teacher/room in any same day/period as Section A!
const SECTION_B_TEMPLATES = {
  monday: [
    { period: 1, subject: 'English', staffId: 'stf-fac-bharathi', room: '102' },
    { period: 2, subject: 'Science', staffId: 'stf-002', room: '102' },
    { period: 3, subject: 'Mathematics', staffId: 'stf-001', room: '102' },
    { period: 4, subject: 'History', staffId: 'stf-fac-samuel', room: '102' },
    { period: 5, subject: 'Biology', staffId: 'stf-fac-janu', room: '102' },
    { period: 6, subject: 'Physics', staffId: 'stf-fac-azeem', room: '102' },
  ],
  tuesday: [
    { period: 1, subject: 'Chemistry', staffId: 'stf-fac-anand', room: 'Lab-2' },
    { period: 2, subject: 'Biology', staffId: 'stf-fac-janu', room: '102' },
    { period: 3, subject: 'Computer Science', staffId: 'stf-fac-bhaskar', room: 'Lab-3' },
    { period: 4, subject: 'Physics', staffId: 'stf-fac-azeem', room: 'PHY-LAB · Physics Lab', roomId: 'room-604082c3' },
    { period: 5, subject: 'Mathematics', staffId: 'stf-001', room: '102' },
    { period: 6, subject: 'English', staffId: 'stf-fac-bharathi', room: '102' },
  ],
  wednesday: [
    { period: 1, subject: 'Mathematics', staffId: 'stf-001', room: '102' },
    { period: 2, subject: 'Chemistry', staffId: 'stf-fac-anand', room: 'Lab-2' },
    { period: 3, subject: 'Computer Science', staffId: 'stf-fac-bhaskar', room: 'Lab-3' },
    { period: 4, subject: 'English', staffId: 'stf-fac-bharathi', room: '102' },
    { period: 5, subject: 'Physics', staffId: 'stf-fac-azeem', room: '102' },
    { period: 6, subject: 'Science', staffId: 'stf-002', room: '102' },
  ],
  thursday: [
    { period: 1, subject: 'English', staffId: 'stf-fac-bharathi', room: '102' },
    { period: 2, subject: 'Science', staffId: 'stf-002', room: '102' },
    { period: 3, subject: 'Chemistry', staffId: 'stf-fac-anand', room: 'Lab-2' },
    { period: 4, subject: 'Biology', staffId: 'stf-fac-janu', room: '102' },
    { period: 5, subject: 'History', staffId: 'stf-fac-samuel', room: '102' },
    { period: 6, subject: 'Mathematics', staffId: 'stf-001', room: '102' },
  ],
  friday: [
    { period: 1, subject: 'Biology', staffId: 'stf-fac-janu', room: '102' },
    { period: 2, subject: 'Computer Science', staffId: 'stf-fac-bhaskar', room: 'Lab-3' },
    { period: 3, subject: 'Mathematics', staffId: 'stf-001', room: '102' },
    { period: 4, subject: 'Science', staffId: 'stf-002', room: '102' },
    { period: 5, subject: 'Chemistry', staffId: 'stf-fac-anand', room: 'Lab-2' },
    { period: 6, subject: 'English', staffId: 'stf-fac-bharathi', room: '102' },
  ],
  saturday: [
    { period: 1, subject: 'English', staffId: 'stf-fac-bharathi', room: '102' },
    { period: 2, subject: 'History', staffId: 'stf-fac-samuel', room: '102' },
    { period: 3, subject: 'Physics', staffId: 'stf-fac-azeem', room: '102' },
    { period: 4, subject: 'Science', staffId: 'stf-002', room: '102' },
  ],
}

function resolveCanonicalFaculty(teacherId, teacherName) {
  if (teacherId && FACULTY_BY_ID.has(teacherId)) {
    return FACULTY_BY_ID.get(teacherId)
  }
  if (teacherId && OLD_STAFF_ID_REMAP[teacherId]) {
    return FACULTY_BY_ID.get(OLD_STAFF_ID_REMAP[teacherId])
  }
  const normalized = (teacherName || '').trim().toLowerCase()
  if (normalized && OLD_NAME_REMAP[normalized]) {
    return FACULTY_BY_ID.get(OLD_NAME_REMAP[normalized])
  }
  for (const fac of CANONICAL_FACULTY) {
    if (normalized === fac.fullName.toLowerCase() || normalized === fac.firstName.toLowerCase()) {
      return fac
    }
  }
  return null
}

async function run() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not configured in .env')
  }
  await mongoose.connect(process.env.MONGODB_URI)
  const db = mongoose.connection.db
  const now = new Date().toISOString()
  const passwordHash = await bcrypt.hash('Demo@1234', 12)
  const report = {}

  // 1. Upsert 8 canonical faculty in `staff` & `users`, and remove dummy teacher records
  const staffCol = db.collection('staff')
  const usersCol = db.collection('users')

  const canonicalStaffIds = CANONICAL_FACULTY.map((f) => f.staffId)
  const canonicalUserIds = CANONICAL_FACULTY.map((f) => f.userId)

  // Keep user-teacher passwordHash if already set; create/update all 8 faculty users
  for (const fac of CANONICAL_FACULTY) {
    const existingUser = await usersCol.findOne({ id: fac.userId })
    await usersCol.updateOne(
      { id: fac.userId },
      {
        $set: {
          id: fac.userId,
          email: fac.email,
          firstName: fac.firstName,
          lastName: fac.lastName,
          role: 'teacher',
          roleId: 'role-teacher',
          tenantId: TENANT_ID,
          schoolId: SCHOOL_ID,
          schoolName: SCHOOL_NAME,
          staffId: fac.staffId,
          permissions: TEACHER_PERMISSIONS,
          isActive: true,
          updatedAt: now,
        },
        $setOnInsert: {
          passwordHash: existingUser?.passwordHash || passwordHash,
          createdAt: now,
        },
      },
      { upsert: true },
    )

    await staffCol.updateOne(
      { id: fac.staffId },
      {
        $set: {
          id: fac.staffId,
          tenantId: TENANT_ID,
          schoolId: SCHOOL_ID,
          employeeId: fac.employeeId,
          firstName: fac.firstName,
          lastName: fac.lastName,
          email: fac.email,
          phone: fac.phone,
          department: fac.department,
          designation: fac.designation,
          qualification: fac.qualification,
          gender: fac.gender,
          joiningDate: fac.joiningDate,
          status: 'active',
          staffCategory: 'academic',
          lifecyclePhase: 'lifecycle',
          address: fac.address,
          city: 'Bangalore',
          state: 'Karnataka',
          subjects: fac.subjects,
          salary: fac.salary,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: fac.joiningDate,
        },
      },
      { upsert: true },
    )
  }

  // Delete stray teacher user accounts (e.g. legacy teacher@mbw.in if distinct from user-teacher)
  const delUsersRes = await usersCol.deleteMany({
    role: { $in: ['teacher', 'faculty'] },
    id: { $nin: canonicalUserIds },
  })
  report.usersUpserted = CANONICAL_FACULTY.length
  report.legacyTeacherUsersDeleted = delUsersRes.deletedCount

  // Mark remaining non-academic staff explicitly as non_academic, and remove stray dummy teacher staff docs
  const allStaff = await staffCol.find({ tenantId: TENANT_ID, schoolId: SCHOOL_ID }).toArray()
  let deletedDummyStaff = 0
  let markedNonAcademic = 0
  for (const s of allStaff) {
    if (canonicalStaffIds.includes(s.id)) continue
    const dept = String(s.department || '').toLowerCase()
    const desig = String(s.designation || '').toLowerCase()
    const isGenuineNonAcademic =
      s.id === 'stf-003' ||
      s.id === 'stf-004' ||
      dept === 'administration' ||
      dept === 'human resources' ||
      dept === 'finance' ||
      dept === 'library'
    if (isGenuineNonAcademic) {
      await staffCol.updateOne({ _id: s._id }, { $set: { staffCategory: 'non_academic', updatedAt: now } })
      markedNonAcademic++
    } else if (
      dept === 'academics' ||
      dept === 'sports' ||
      desig.includes('teacher') ||
      desig.includes('professor') ||
      desig.includes('coach') ||
      ['stf-005', 'stf-d5159ec4', 'stf-8d1055a1', 'sta-fe8e178e'].includes(s.id)
    ) {
      await staffCol.deleteOne({ _id: s._id })
      deletedDummyStaff++
    }
  }
  report.staffNonAcademicMarked = markedNonAcademic
  report.dummyTeacherStaffDeleted = deletedDummyStaff

  // 2. Remap teacherId & teacherName across `timetable`
  const ttCol = db.collection('timetable')
  const allSlots = await ttCol.find({ tenantId: TENANT_ID, schoolId: SCHOOL_ID }).toArray()
  let ttRemapped = 0
  for (const slot of allSlots) {
    const resolved = resolveCanonicalFaculty(slot.teacherId, slot.teacherName) || CANONICAL_FACULTY[0]
    if (slot.teacherId !== resolved.staffId || slot.teacherName !== resolved.fullName) {
      await ttCol.updateOne(
        { _id: slot._id },
        {
          $set: {
            teacherId: resolved.staffId,
            teacherName: resolved.fullName,
            updatedAt: now,
          },
        },
      )
      ttRemapped++
    }
  }
  report.timetableSlotsRemapped = ttRemapped

  // Ensure Active version (ttv-871ed09f) and Draft versions have complete Mon-Sat (including Thursday) coverage
  const versionsCol = db.collection('timetable_versions')
  const activeVersion = await versionsCol.findOne({
    tenantId: TENANT_ID,
    schoolId: SCHOOL_ID,
    academicYearId: ACTIVE_ACADEMIC_YEAR_ID,
    status: 'active',
  })

  if (activeVersion) {
    // Rebuild activeVersion slots for 10-A and 10-B with conflict-free Mon-Sat schedule using all 8 teachers
    const existingActiveSlots = await ttCol.find({ timetableVersionId: activeVersion.id }).toArray()
    const slotKey = (s) => `${s.class}-${s.section}-${s.dayOfWeek}-${s.period}`
    const existingByKey = new Map(existingActiveSlots.map((s) => [slotKey(s), s]))
    let activeUpserts = 0

    const sectionsToPopulate = [
      { class: '10', section: 'A', classId: 'sch-aba0db6e', sectionId: 'sec-1c0b5bfa', templates: SECTION_A_TEMPLATES },
      { class: '10', section: 'B', classId: 'sch-aba0db6e', sectionId: 'sec-eefafbaf', templates: SECTION_B_TEMPLATES },
    ]

    for (const secCfg of sectionsToPopulate) {
      for (const [dayOfWeek, periods] of Object.entries(secCfg.templates)) {
        for (const tpl of periods) {
          const bell = BELL_PERIODS.find((b) => b.period === tpl.period)
          const fac = FACULTY_BY_ID.get(tpl.staffId)
          const key = `${secCfg.class}-${secCfg.section}-${dayOfWeek}-${tpl.period}`
          const existing = existingByKey.get(key)
          if (existing) {
            // Preserve existing slot id/lock state, ensure canonical teacher & timings
            const resolved = resolveCanonicalFaculty(existing.teacherId, existing.teacherName) || fac
            await ttCol.updateOne(
              { _id: existing._id },
              {
                $set: {
                  teacherId: resolved.staffId,
                  teacherName: resolved.fullName,
                  subject: existing.subject === 'computers' ? 'Computer Science' : existing.subject,
                  startTime: existing.startTime || bell.startTime,
                  endTime: existing.endTime || bell.endTime,
                  room: existing.room || tpl.room,
                  updatedAt: now,
                },
              },
            )
          } else {
            await ttCol.insertOne({
              id: `tt-${activeVersion.id.slice(-4)}-${secCfg.section.toLowerCase()}-${dayOfWeek.slice(0, 3)}-p${tpl.period}`,
              tenantId: TENANT_ID,
              schoolId: SCHOOL_ID,
              academicYearId: ACTIVE_ACADEMIC_YEAR_ID,
              timetableVersionId: activeVersion.id,
              classId: secCfg.classId,
              sectionId: secCfg.sectionId,
              class: secCfg.class,
              section: secCfg.section,
              dayOfWeek,
              period: tpl.period,
              startTime: bell.startTime,
              endTime: bell.endTime,
              subject: tpl.subject,
              teacherId: fac.staffId,
              teacherName: fac.fullName,
              room: tpl.room,
              ...(tpl.roomId ? { roomId: tpl.roomId } : {}),
              isLocked: false,
              createdAt: now,
              updatedAt: now,
            })
            activeUpserts++
          }
        }
      }
    }
    report.activeVersionId = activeVersion.id
    report.activeVersionSlotsAdded = activeUpserts
  }

  // Ensure any draft version that has slots also has Thursday coverage
  const draftVersions = await versionsCol.find({
    tenantId: TENANT_ID,
    schoolId: SCHOOL_ID,
    status: 'draft',
  }).toArray()
  let draftThuAdded = 0
  for (const dv of draftVersions) {
    const dvSlots = await ttCol.find({ timetableVersionId: dv.id }).toArray()
    if (dvSlots.length === 0) continue
    const hasThursday = dvSlots.some((s) => s.dayOfWeek === 'thursday')
    if (!hasThursday) {
      for (const tpl of SECTION_A_TEMPLATES.thursday) {
        const bell = BELL_PERIODS.find((b) => b.period === tpl.period)
        const fac = FACULTY_BY_ID.get(tpl.staffId)
        await ttCol.insertOne({
          id: `tt-${dv.id.slice(-4)}-a-thu-p${tpl.period}`,
          tenantId: TENANT_ID,
          schoolId: SCHOOL_ID,
          academicYearId: dv.academicYearId || ACTIVE_ACADEMIC_YEAR_ID,
          timetableVersionId: dv.id,
          classId: 'sch-aba0db6e',
          sectionId: 'sec-1c0b5bfa',
          class: '10',
          section: 'A',
          dayOfWeek: 'thursday',
          period: tpl.period,
          startTime: bell.startTime,
          endTime: bell.endTime,
          subject: tpl.subject,
          teacherId: fac.staffId,
          teacherName: fac.fullName,
          room: tpl.room,
          ...(tpl.roomId ? { roomId: tpl.roomId } : {}),
          isLocked: false,
          createdAt: now,
          updatedAt: now,
        })
        draftThuAdded++
      }
    }
  }
  report.draftThursdaySlotsAdded = draftThuAdded

  // 3. Standardize `class_subject_assignments` for Class 10-A & 10-B
  const csaCol = db.collection('class_subject_assignments')
  const existingCsa = await csaCol.find({ tenantId: TENANT_ID, schoolId: SCHOOL_ID }).toArray()
  let csaRemapped = 0
  for (const csa of existingCsa) {
    const resolved = resolveCanonicalFaculty(csa.teacherId, csa.teacherName) || CANONICAL_FACULTY[4]
    if (csa.teacherId !== resolved.staffId || csa.teacherName !== resolved.fullName || csa.subject === 'computers') {
      await csaCol.updateOne(
        { _id: csa._id },
        {
          $set: {
            teacherId: resolved.staffId,
            teacherName: resolved.fullName,
            subject: csa.subject === 'computers' ? 'Computer Science' : csa.subject,
            updatedAt: now,
          },
        },
      )
      csaRemapped++
    }
  }
  const canonicalAssignments = [
    { id: 'csa-10a-math', classId: 'sch-aba0db6e', sectionId: 'sec-1c0b5bfa', className: '10', sectionName: 'A', subject: 'Mathematics', teacherId: 'stf-001', teacherName: 'Dileep Kumar' },
    { id: 'csa-10a-sci', classId: 'sch-aba0db6e', sectionId: 'sec-1c0b5bfa', className: '10', sectionName: 'A', subject: 'Science', teacherId: 'stf-002', teacherName: 'Manoj Kumar' },
    { id: 'csa-10a-phy', classId: 'sch-aba0db6e', sectionId: 'sec-1c0b5bfa', className: '10', sectionName: 'A', subject: 'Physics', teacherId: 'stf-fac-azeem', teacherName: 'Azeem' },
    { id: 'csa-10a-chem', classId: 'sch-aba0db6e', sectionId: 'sec-1c0b5bfa', className: '10', sectionName: 'A', subject: 'Chemistry', teacherId: 'stf-fac-anand', teacherName: 'Anand' },
    { id: 'csa-10a-cs', classId: 'sch-aba0db6e', sectionId: 'sec-1c0b5bfa', className: '10', sectionName: 'A', subject: 'Computer Science', teacherId: 'stf-fac-bhaskar', teacherName: 'Bhaskar' },
    { id: 'csa-10a-hist', classId: 'sch-aba0db6e', sectionId: 'sec-1c0b5bfa', className: '10', sectionName: 'A', subject: 'History', teacherId: 'stf-fac-samuel', teacherName: 'Samuel' },
    { id: 'csa-10a-eng', classId: 'sch-aba0db6e', sectionId: 'sec-1c0b5bfa', className: '10', sectionName: 'A', subject: 'English', teacherId: 'stf-fac-bharathi', teacherName: 'Bharathi' },
    { id: 'csa-10a-bio', classId: 'sch-aba0db6e', sectionId: 'sec-1c0b5bfa', className: '10', sectionName: 'A', subject: 'Biology', teacherId: 'stf-fac-janu', teacherName: 'Janu' },
  ]
  for (const csa of canonicalAssignments) {
    await csaCol.updateOne(
      { classId: csa.classId, sectionId: csa.sectionId, subject: csa.subject, tenantId: TENANT_ID, schoolId: SCHOOL_ID },
      {
        $set: {
          ...csa,
          tenantId: TENANT_ID,
          schoolId: SCHOOL_ID,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    )
  }
  report.classSubjectAssignmentsRemapped = csaRemapped

  // 4. Remap teacher/staff references across remaining academic & HRMS collections
  const collectionsWithTeacherFields = [
    { name: 'courses', idField: 'teacherId', nameField: 'teacherName' },
    { name: 'homework', idField: 'teacherId', nameField: 'teacherName' },
    { name: 'assignments', idField: 'teacherId', nameField: 'teacherName' },
    { name: 'exams', idField: 'teacherId', nameField: 'teacherName' },
    { name: 'leave_requests', idField: 'staffId', nameField: 'staffName' },
    { name: 'payslips', idField: 'staffId', nameField: 'staffName' },
    { name: 'staff_attendance', idField: 'staffId', nameField: 'staffName' },
    { name: 'staff_appraisals', idField: 'staffId', nameField: null },
    { name: 'staff_duties', idField: 'staffId', nameField: 'staffName' },
    { name: 'substitution_requests', idField: 'absentTeacherId', nameField: 'absentTeacherName' },
    { name: 'substitution_requests', idField: 'substituteTeacherId', nameField: 'substituteTeacherName' },
    { name: 'support_tickets', idField: 'userId', nameField: 'userName' },
  ]

  for (const cfg of collectionsWithTeacherFields) {
    const col = db.collection(cfg.name)
    const docs = await col.find({ tenantId: TENANT_ID, schoolId: SCHOOL_ID }).toArray()
    let updated = 0
    for (const doc of docs) {
      const oldId = doc[cfg.idField]
      const oldName = cfg.nameField ? doc[cfg.nameField] : undefined
      // Only remap if id matches a known faculty/old-teacher id or name matches a known old teacher name
      const isTeacherUser = cfg.name === 'support_tickets' && (oldId === 'user-teacher' || String(oldName || '').toLowerCase() === 'john teacher')
      if (isTeacherUser) {
        await col.updateOne(
          { _id: doc._id },
          { $set: { userId: 'user-teacher', userName: 'Dileep Kumar', updatedAt: now } },
        )
        updated++
        continue
      }
      const resolved = resolveCanonicalFaculty(oldId, oldName)
      if (!resolved) continue
      const needsUpdate = oldId !== resolved.staffId || (cfg.nameField && doc[cfg.nameField] !== resolved.fullName)
      if (needsUpdate) {
        const setObj = { [cfg.idField]: resolved.staffId, updatedAt: now }
        if (cfg.nameField) setObj[cfg.nameField] = resolved.fullName
        await col.updateOne({ _id: doc._id }, { $set: setObj })
        updated++
      }
    }
    report[`${cfg.name}_${cfg.idField}_updated`] = updated
  }

  // Final verification summary
  const finalFaculty = await staffCol
    .find({ tenantId: TENANT_ID, schoolId: SCHOOL_ID, staffCategory: { $ne: 'non_academic' } })
    .project({ id: 1, employeeId: 1, firstName: 1, lastName: 1, email: 1, status: 1, staffCategory: 1 })
    .toArray()

  const activeSlotsSummary = activeVersion
    ? await ttCol.aggregate([
        { $match: { timetableVersionId: activeVersion.id } },
        { $group: { _id: '$dayOfWeek', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]).toArray()
    : []

  console.log('=== Standardization Report ===')
  console.log(JSON.stringify(report, null, 2))
  console.log('\n=== Active Academic Faculty (should be exact 8) ===')
  console.table(
    finalFaculty.map((f) => ({
      id: f.id,
      employeeId: f.employeeId,
      name: `${f.firstName} ${f.lastName || ''}`.trim(),
      email: f.email,
      status: f.status,
      category: f.staffCategory,
    })),
  )
  console.log('\n=== Active Version Slot Count by Day ===')
  console.table(activeSlotsSummary.map((d) => ({ dayOfWeek: d._id, slots: d.count })))

  await mongoose.disconnect()
}

run().catch((err) => {
  console.error('standardizeFaculty failed:', err)
  process.exit(1)
})
