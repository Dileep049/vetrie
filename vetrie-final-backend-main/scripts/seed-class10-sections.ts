/**
 * Idempotently inserts 2 active Class 10 students each for Sections B, C, and D,
 * matching the tenantId, schoolId, academicYear, class, and status format of Section A.
 *
 * Usage: npx tsx scripts/seed-class10-sections.ts
 */
import { connectDatabase, disconnectDatabase } from '../src/config/database.js'
import { connectRedis, cacheDelPattern, disconnectRedis } from '../src/config/redis.js'
import { StudentModel } from '../src/models/Student.js'
import { withTimestamps } from '../src/models/base.js'

interface StudentSeedSpec {
  id: string
  studentCode: string
  rollNumber: string
  admissionNumber: string
  firstName: string
  lastName: string
  email: string
  gender: 'male' | 'female'
  section: 'B' | 'C' | 'D'
  address: string
  pincode: string
}

const TARGET_STUDENTS: StudentSeedSpec[] = [
  {
    id: 'stu-10b-01',
    studentCode: '10-B-01',
    rollNumber: '10-B-01',
    admissionNumber: 'ADM-2024-101',
    firstName: 'Dileep',
    lastName: ' ',
    email: 'dileep.10b@student.mbw.in',
    gender: 'male',
    section: 'B',
    address: '10 Indiranagar',
    pincode: '560038',
  },
  {
    id: 'stu-10b-02',
    studentCode: '10-B-02',
    rollNumber: '10-B-02',
    admissionNumber: 'ADM-2024-102',
    firstName: 'Rohit',
    lastName: ' ',
    email: 'rohit.10b@student.mbw.in',
    gender: 'male',
    section: 'B',
    address: '22 Koramangala',
    pincode: '560034',
  },
  {
    id: 'stu-10c-01',
    studentCode: '10-C-01',
    rollNumber: '10-C-01',
    admissionNumber: 'ADM-2024-103',
    firstName: 'Karthik',
    lastName: 'Reddy',
    email: 'karthik.reddy@student.mbw.in',
    gender: 'male',
    section: 'C',
    address: '14 Jayanagar',
    pincode: '560041',
  },
  {
    id: 'stu-10c-02',
    studentCode: '10-C-02',
    rollNumber: '10-C-02',
    admissionNumber: 'ADM-2024-104',
    firstName: 'Sneha',
    lastName: 'Rao',
    email: 'sneha.rao@student.mbw.in',
    gender: 'female',
    section: 'C',
    address: '31 Malleswaram',
    pincode: '560003',
  },
  {
    id: 'stu-10d-01',
    studentCode: '10-D-01',
    rollNumber: '10-D-01',
    admissionNumber: 'ADM-2024-105',
    firstName: 'Arjun',
    lastName: 'Verma',
    email: 'arjun.verma@student.mbw.in',
    gender: 'male',
    section: 'D',
    address: '9 Whitefield',
    pincode: '560066',
  },
  {
    id: 'stu-10d-02',
    studentCode: '10-D-02',
    rollNumber: '10-D-02',
    admissionNumber: 'ADM-2024-106',
    firstName: 'Ananya',
    lastName: 'Nair',
    email: 'ananya.nair@student.mbw.in',
    gender: 'female',
    section: 'D',
    address: '45 HSR Layout',
    pincode: '560102',
  },
]

async function main() {
  await connectDatabase()
  await connectRedis()

  const template =
    (await StudentModel.findOne({ class: '10', section: 'A', status: 'active' }).lean()) ??
    (await StudentModel.findOne({ status: 'active' }).lean())

  const tenantId = template?.tenantId || 'tenant-001'
  const schoolId = template?.schoolId || 'school-001'
  const academicYear = template?.academicYear
  const city = template?.city || 'Bangalore'
  const state = template?.state || 'Karnataka'
  const dateOfBirth = template?.dateOfBirth || '2011-07-03'
  const enrollmentDate = template?.enrollmentDate || new Date().toISOString()

  let inserted = 0
  let updated = 0

  for (const spec of TARGET_STUDENTS) {
    const existing = await StudentModel.findOne({
      schoolId,
      $or: [{ studentCode: spec.studentCode }, { rollNumber: spec.rollNumber }],
    }).lean()

    const doc = withTimestamps(
      {
        id: existing?.id ?? spec.id,
        tenantId,
        schoolId,
        ...(academicYear ? { academicYear } : {}),
        studentCode: spec.studentCode,
        admissionNumber: existing?.admissionNumber ?? spec.admissionNumber,
        rollNumber: spec.rollNumber,
        firstName: spec.firstName,
        lastName: spec.lastName,
        email: spec.email,
        dateOfBirth,
        gender: spec.gender,
        class: '10',
        section: spec.section,
        address: spec.address,
        city,
        state,
        pincode: spec.pincode,
        status: 'active' as const,
        enrollmentDate,
      },
      existing ?? undefined,
    )

    await StudentModel.updateOne(
      { schoolId, studentCode: spec.studentCode },
      { $set: doc },
      { upsert: true },
    )

    if (existing) {
      updated += 1
      console.log(`Updated ${spec.studentCode}: ${spec.firstName} ${spec.lastName}`.trim())
    } else {
      inserted += 1
      console.log(`Inserted ${spec.studentCode}: ${spec.firstName} ${spec.lastName}`.trim())
    }
  }

  await Promise.all([
    cacheDelPattern('cache:*/school/students*'),
    cacheDelPattern('cache:*/attendance*'),
  ])

  const summary = await StudentModel.aggregate([
    { $match: { schoolId, class: '10', status: 'active' } },
    { $group: { _id: '$section', count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ])

  console.log(`Done. Inserted: ${inserted}, Updated: ${updated}`)
  console.log('Active Class 10 section counts:', JSON.stringify(summary))

  await disconnectRedis()
  await disconnectDatabase()
}

main().catch(async (err) => {
  console.error(err)
  await disconnectDatabase().catch(() => undefined)
  process.exit(1)
})
