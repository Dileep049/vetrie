import { v4 as uuidv4 } from 'uuid'
import { isSchoolDemoModeEnabled } from '../config/env.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { ParentModel } from '../models/Parent.js'
import { Role } from '../models/Role.js'
import { SchoolModel, type ISchool } from '../models/School.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { SchoolSetupModel } from '../models/SchoolSetup.js'
import { StaffModel } from '../models/Staff.js'
import { StudentModel } from '../models/Student.js'
import { StudentParentLinkModel } from '../models/StudentParentLink.js'
import { TenantModel } from '../models/Tenant.js'
import { User } from '../models/User.js'
import { hashPassword } from '../utils/password.js'

export type SchoolDemoRoleSlug =
  | 'admin'
  | 'principal'
  | 'hr'
  | 'hod'
  | 'crm'
  | 'accounts'
  | 'staff'
  | 'teacher'
  | 'parent'
  | 'student'

export interface SchoolDemoRoleSpec {
  role: SchoolDemoRoleSlug
  label: string
  subtitle: string
  firstName: string
  lastName: string
  emailPrefix: string
  passwordTag: string
  roleId: string
  mode: 'staff' | 'student'
}

export interface SchoolDemoAccountCredential {
  role: SchoolDemoRoleSlug
  label: string
  subtitle: string
  email: string
  password: string
  mode: 'staff' | 'student'
}

export const SCHOOL_DEMO_ROLE_SPECS: readonly SchoolDemoRoleSpec[] = [
  {
    role: 'admin',
    label: 'Admin',
    subtitle: 'School Administrator',
    firstName: 'Demo',
    lastName: 'Admin',
    emailPrefix: 'admin',
    passwordTag: 'Admin',
    roleId: 'role-admin',
    mode: 'staff',
  },
  {
    role: 'principal',
    label: 'Principal',
    subtitle: 'Head of School',
    firstName: 'Demo',
    lastName: 'Principal',
    emailPrefix: 'principal',
    passwordTag: 'Principal',
    roleId: 'role-principal',
    mode: 'staff',
  },
  {
    role: 'hr',
    label: 'HR',
    subtitle: 'Human Resources',
    firstName: 'Demo',
    lastName: 'HR Manager',
    emailPrefix: 'hr',
    passwordTag: 'Hr',
    roleId: 'role-hr',
    mode: 'staff',
  },
  {
    role: 'hod',
    label: 'HOD',
    subtitle: 'Department Head',
    firstName: 'Demo',
    lastName: 'HOD',
    emailPrefix: 'hod',
    passwordTag: 'Hod',
    roleId: 'role-hod',
    mode: 'staff',
  },
  {
    role: 'crm',
    label: 'CRE',
    subtitle: 'Admissions & Relations',
    firstName: 'Demo',
    lastName: 'CRE Executive',
    emailPrefix: 'cre',
    passwordTag: 'Cre',
    roleId: 'role-crm',
    mode: 'staff',
  },
  {
    role: 'accounts',
    label: 'Accounts',
    subtitle: 'Fee & Finance Team',
    firstName: 'Demo',
    lastName: 'Accounts',
    emailPrefix: 'accounts',
    passwordTag: 'Accounts',
    roleId: 'role-accounts',
    mode: 'staff',
  },
  {
    role: 'staff',
    label: 'Staff',
    subtitle: 'Campus Operations',
    firstName: 'Demo',
    lastName: 'Staff',
    emailPrefix: 'staff',
    passwordTag: 'Staff',
    roleId: 'role-staff',
    mode: 'staff',
  },
  {
    role: 'teacher',
    label: 'Teacher',
    subtitle: 'Faculty & Academics',
    firstName: 'Demo',
    lastName: 'Teacher',
    emailPrefix: 'teacher',
    passwordTag: 'Teacher',
    roleId: 'role-teacher',
    mode: 'staff',
  },
  {
    role: 'parent',
    label: 'Parent',
    subtitle: 'Guardian Portal',
    firstName: 'Demo',
    lastName: 'Parent',
    emailPrefix: 'parent',
    passwordTag: 'Parent',
    roleId: 'role-parent',
    mode: 'staff',
  },
  {
    role: 'student',
    label: 'Student',
    subtitle: 'Student Portal',
    firstName: 'Demo',
    lastName: 'Student',
    emailPrefix: 'student',
    passwordTag: 'Student',
    roleId: 'role-student',
    mode: 'student',
  },
] as const

const inFlightProvision = new Map<string, Promise<void>>()

export function toSandboxTenantId(realTenantId: string): string {
  return realTenantId.startsWith('demo-') ? realTenantId : `demo-${realTenantId}`
}

export function toSandboxSchoolId(realSchoolId: string): string {
  return realSchoolId.startsWith('demo-') ? realSchoolId : `demo-${realSchoolId}`
}

export function fromSandboxSchoolId(sandboxOrRealSchoolId?: string): string {
  if (!sandboxOrRealSchoolId) return ''
  return sandboxOrRealSchoolId.startsWith('demo-')
    ? sandboxOrRealSchoolId.slice(5)
    : sandboxOrRealSchoolId
}

export function normalizeDemoDomainSlug(slug?: string, fallbackId?: string): string {
  const clean = String(slug || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (clean) return clean
  return (
    String(fallbackId || 'school')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'school'
  )
}

function buildSandboxDemoPassword(passwordTag: string, school: Pick<ISchool, 'code' | 'id'>): string {
  const codeSuffix = String(school.code || school.id || 'EDU')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 8)
    .toUpperCase() || 'EDU01'
  return `Sandbox${passwordTag}@${codeSuffix}!`
}

export function isSchoolPortalDemoActive(school?: Pick<ISchool, 'demoModeEnabled' | 'isDemoSandbox'> | null): boolean {
  if (!isSchoolDemoModeEnabled()) return false
  if (!school || school.isDemoSandbox) return false
  return school.demoModeEnabled !== false
}

export function getDemoCredentialsForSchool(
  school: Pick<ISchool, 'id' | 'slug' | 'code' | 'demoModeEnabled' | 'isDemoSandbox'>,
): SchoolDemoAccountCredential[] {
  if (!isSchoolPortalDemoActive(school)) return []
  const domainSlug = normalizeDemoDomainSlug(school.slug, school.id)
  return SCHOOL_DEMO_ROLE_SPECS.map((spec) => ({
    role: spec.role,
    label: spec.label,
    subtitle: spec.subtitle,
    email: `${spec.emailPrefix}@${domainSlug}.demo`,
    password: buildSandboxDemoPassword(spec.passwordTag, school),
    mode: spec.mode,
  }))
}

export function isDemoCredentialEmailForSchool(
  identifier: string,
  school: Pick<ISchool, 'id' | 'slug'>,
): boolean {
  const clean = String(identifier || '').trim().toLowerCase()
  if (!clean.endsWith('.demo')) return false
  const domainSlug = normalizeDemoDomainSlug(school.slug, school.id)
  return SCHOOL_DEMO_ROLE_SPECS.some((spec) => clean === `${spec.emailPrefix}@${domainSlug}.demo`)
}

async function provisionSandboxInternal(realSchool: ISchool): Promise<void> {
  const demoTenantId = toSandboxTenantId(realSchool.tenantId)
  const demoSchoolId = toSandboxSchoolId(realSchool.id)
  const domainSlug = normalizeDemoDomainSlug(realSchool.slug, realSchool.id)
  const now = new Date().toISOString()
  const isActive = realSchool.status === 'active'
  const demoContactEmail = `demo@${domainSlug}.demo`

  // 1. Upsert isolated sandbox Tenant & School mirroring only branding and location
  await TenantModel.updateOne(
    { id: demoTenantId },
    {
      $set: {
        name: realSchool.tenantName || `${realSchool.name} Sandbox`,
        slug: `demo-${domainSlug}`,
        contactEmail: demoContactEmail,
        contactPhone: realSchool.phone,
        country: realSchool.country,
        countryCode: realSchool.countryCode,
        state: realSchool.state,
        stateCode: realSchool.stateCode,
        city: realSchool.city,
        cityId: realSchool.cityId,
        address: realSchool.address,
        pincode: realSchool.pincode || '',
        primarySchoolId: demoSchoolId,
        primarySchoolCode: realSchool.code,
        primarySchoolName: realSchool.name,
        isActive,
        isDemoSandbox: true,
        parentTenantId: realSchool.tenantId,
        schoolCount: 1,
        updatedAt: now,
      },
      $setOnInsert: {
        id: demoTenantId,
        createdAt: now,
      },
    },
    { upsert: true },
  )

  await SchoolModel.updateOne(
    { id: demoSchoolId },
    {
      $set: {
        tenantId: demoTenantId,
        tenantName: realSchool.tenantName || realSchool.name,
        name: realSchool.name,
        slug: `demo-${domainSlug}`,
        code: realSchool.code,
        email: demoContactEmail,
        phone: realSchool.phone || '+91 9000000000',
        address: realSchool.address || 'Demo Campus',
        city: realSchool.city || 'Campus City',
        state: realSchool.state || 'State',
        country: realSchool.country || 'India',
        countryCode: realSchool.countryCode,
        stateCode: realSchool.stateCode,
        cityId: realSchool.cityId,
        pincode: realSchool.pincode || '000000',
        principalName: 'Demo Principal',
        status: isActive ? 'active' : 'inactive',
        logo: realSchool.logo,
        branding: realSchool.branding,
        isSetupCompleted: true,
        isDemoSandbox: true,
        parentSchoolId: realSchool.id,
        updatedAt: now,
      },
      $setOnInsert: {
        id: demoSchoolId,
        studentCount: 1,
        staffCount: 1,
        createdAt: now,
      },
    },
    { upsert: true },
  )

  // 2. Ensure sandbox Academic Setup marks completed so Demo Admin lands directly on Dashboard
  await SchoolSetupModel.updateOne(
    { schoolId: demoSchoolId },
    {
      $set: { tenantId: demoTenantId, status: 'completed', updatedAt: now },
      $setOnInsert: {
        id: `setup-${demoSchoolId}`,
        schoolId: demoSchoolId,
        stepOverrides: [],
        stepStatus: {},
        lastCompletedStep: 7,
        completedAt: now,
        createdAt: now,
      },
    },
    { upsert: true },
  )

  // 3. Ensure minimal isolated starter records inside demoSchoolId ONLY
  const sandboxYearId = `ay-demo-${realSchool.id}`
  const existingYear = await AcademicYearModel.findOne({ id: sandboxYearId }).lean()
  if (!existingYear) {
    await AcademicYearModel.create({
      id: sandboxYearId,
      tenantId: demoTenantId,
      schoolId: demoSchoolId,
      label: '2026-27',
      start: '2026-04-01',
      end: '2027-03-31',
      status: 'active',
      isCurrent: true,
      terms: [
        { id: `term-1-${realSchool.id}`, name: 'Term 1', start: '2026-04-01', end: '2026-09-30' },
        { id: `term-2-${realSchool.id}`, name: 'Term 2', start: '2026-10-01', end: '2027-03-31' },
      ],
      holidays: [],
      weekends: [false, false, false, false, false, false, true],
      createdAt: now,
      updatedAt: now,
    })
  }

  const sandboxClassId = `cls-demo-${realSchool.id}`
  const existingClass = await SchoolClassModel.findOne({ id: sandboxClassId }).lean()
  if (!existingClass) {
    await SchoolClassModel.create({
      id: sandboxClassId,
      tenantId: demoTenantId,
      schoolId: demoSchoolId,
      name: 'Grade 6 - A',
      gradeLabel: 'Grade 6',
      academicYear: '2026-27',
      academicYearId: sandboxYearId,
      capacityMode: 'fixed',
      capacity: 40,
      sections: [{ id: `sec-a-${realSchool.id}`, name: 'A', capacity: 40 }],
      status: 'active',
      createdAt: now,
      updatedAt: now,
    })
  }

  const demoParentId = `par-demo-${realSchool.id}`
  const demoStudentId = `stu-demo-${realSchool.id}`
  const demoTeacherStaffId = `stf-demo-teacher-${realSchool.id}`
  const demoParentEmail = `parent@${domainSlug}.demo`
  const demoStudentEmail = `student@${domainSlug}.demo`
  const demoTeacherEmail = `teacher@${domainSlug}.demo`
  const demoStudentUserId = `usr-demo-student-${realSchool.id}`

  const [existingParent, existingStudent, existingStaff] = await Promise.all([
    ParentModel.findOne({ id: demoParentId }).lean(),
    StudentModel.findOne({ id: demoStudentId }).lean(),
    StaffModel.findOne({ id: demoTeacherStaffId }).lean(),
  ])

  if (!existingStaff) {
    await StaffModel.create({
      id: demoTeacherStaffId,
      tenantId: demoTenantId,
      schoolId: demoSchoolId,
      employeeId: `DEMO-${realSchool.code}-T01`,
      firstName: 'Demo',
      lastName: 'Teacher',
      email: demoTeacherEmail,
      phone: realSchool.phone || '+91 9000000001',
      department: 'Academics',
      designation: 'Senior Teacher',
      joiningDate: '2026-04-01',
      status: 'active',
      address: realSchool.address || 'Demo Campus',
      city: realSchool.city || 'Campus City',
      state: realSchool.state || 'State',
      staffCategory: 'academic',
      teachingSubjects: ['Mathematics', 'Science'],
      eligibleGrades: ['Grade 6'],
      eligibleSections: ['A'],
      classTeacherEligible: true,
      lmsInstructorEligible: true,
      createdAt: now,
      updatedAt: now,
    })
  }

  if (!existingParent) {
    await ParentModel.create({
      id: demoParentId,
      tenantId: demoTenantId,
      schoolId: demoSchoolId,
      firstName: 'Demo',
      lastName: 'Parent',
      email: demoParentEmail,
      phone: '+91 9000000002',
      relation: 'father',
      childrenIds: [demoStudentId],
      childrenNames: ['Demo Student'],
      address: realSchool.address || 'Demo Campus',
      city: realSchool.city || 'Campus City',
      state: realSchool.state || 'State',
      pincode: realSchool.pincode || '000000',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    })
  }

  if (!existingStudent) {
    await StudentModel.create({
      id: demoStudentId,
      tenantId: demoTenantId,
      schoolId: demoSchoolId,
      studentCode: `DEMO-${realSchool.code}-001`,
      admissionNumber: `DEMO-${realSchool.code}-001`,
      rollNumber: '101',
      firstName: 'Demo',
      lastName: 'Student',
      email: demoStudentEmail,
      phone: '+91 9000000003',
      userId: demoStudentUserId,
      dateOfBirth: '2014-06-15',
      gender: 'female',
      class: 'Grade 6',
      section: 'A',
      academicYear: '2026-27',
      parentId: demoParentId,
      parentName: 'Demo Parent',
      address: realSchool.address || 'Demo Campus',
      city: realSchool.city || 'Campus City',
      state: realSchool.state || 'State',
      country: realSchool.country || 'India',
      pincode: realSchool.pincode || '000000',
      registrationMode: 'direct',
      status: 'active',
      enrollmentDate: '2026-04-01',
      createdAt: now,
      updatedAt: now,
    })
    await StudentParentLinkModel.updateOne(
      { studentId: demoStudentId, parentId: demoParentId },
      {
        $setOnInsert: {
          id: `spl-demo-${realSchool.id}`,
          tenantId: demoTenantId,
          schoolId: demoSchoolId,
          studentId: demoStudentId,
          parentId: demoParentId,
          relation: 'father',
          isPrimary: true,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true },
    )
  }

  // 4. Upsert all 10 isolated sandbox demo users (`isDemo: true`, `demoSourceSchoolId: realSchool.id`)
  const systemRoles = await Role.find({ isSystem: true, slug: { $ne: 'super_admin' } }).lean()
  const roleById = new Map(systemRoles.map((r) => [r.id, r]))
  const roleBySlug = new Map(systemRoles.map((r) => [String(r.slug).toLowerCase(), r]))

  await Promise.all(
    SCHOOL_DEMO_ROLE_SPECS.map(async (spec) => {
      const email = `${spec.emailPrefix}@${domainSlug}.demo`
      const rawPassword = buildSandboxDemoPassword(spec.passwordTag, realSchool)
      const roleDoc = roleById.get(spec.roleId) ?? roleBySlug.get(spec.role)
      const roleId = roleDoc?.id ?? spec.roleId
      const permissions = Array.isArray(roleDoc?.permissions) ? roleDoc.permissions : []

      const existingUser = await User.findOne({
        $or: [
          { email },
          { isDemo: true, demoSourceSchoolId: realSchool.id, role: spec.role },
        ],
      })

      const deterministicId =
        spec.role === 'student'
          ? demoStudentUserId
          : `usr-demo-${spec.role}-${realSchool.id}-${uuidv4().slice(0, 4)}`

      if (existingUser) {
        const nextUpdates: Record<string, unknown> = {
          email,
          tenantId: demoTenantId,
          schoolId: demoSchoolId,
          schoolName: realSchool.name,
          roleId,
          permissions,
          isDemo: true,
          demoSourceSchoolId: realSchool.id,
          isActive,
          mustChangePassword: false,
          passwordSetupRequired: false,
          updatedAt: now,
        }
        if (spec.role === 'student' && !existingUser.studentId) {
          nextUpdates.studentId = demoStudentId
        }
        if (spec.role === 'parent' && !existingUser.parentId) {
          nextUpdates.parentId = demoParentId
        }
        await User.updateOne({ id: existingUser.id }, { $set: nextUpdates })
        return
      }

      const passwordHash = await hashPassword(rawPassword)
      await User.create({
        id: deterministicId,
        email,
        passwordHash,
        firstName: spec.firstName,
        lastName: spec.lastName,
        role: spec.role,
        roleId,
        tenantId: demoTenantId,
        schoolId: demoSchoolId,
        schoolName: realSchool.name,
        ...(spec.role === 'student' ? { studentId: demoStudentId } : {}),
        ...(spec.role === 'parent' ? { parentId: demoParentId } : {}),
        ...(spec.role === 'accounts' ? { isAccountsAuthorized: true } : {}),
        permissions,
        isActive,
        isDemo: true,
        demoSourceSchoolId: realSchool.id,
        mustChangePassword: false,
        passwordSetupRequired: false,
        invitationStatus: 'accepted',
        createdAt: now,
        updatedAt: now,
      })
    }),
  )
}

export const schoolDemoService = {
  isEnabledForSchool: isSchoolPortalDemoActive,
  getCredentials: getDemoCredentialsForSchool,
  isDemoEmailForSchool: isDemoCredentialEmailForSchool,

  async ensureSchoolDemoSandbox(realSchool: ISchool): Promise<SchoolDemoAccountCredential[]> {
    if (!isSchoolPortalDemoActive(realSchool)) return []
    const key = realSchool.id
    let pending = inFlightProvision.get(key)
    if (!pending) {
      pending = provisionSandboxInternal(realSchool).finally(() => {
        inFlightProvision.delete(key)
      })
      inFlightProvision.set(key, pending)
    }
    await pending
    return getDemoCredentialsForSchool(realSchool)
  },

  async syncDemoSandboxBranding(realSchoolId: string): Promise<void> {
    const realSchool = await SchoolModel.findOne({ id: realSchoolId, isDemoSandbox: { $ne: true } }).lean()
    if (!realSchool) return
    const demoSchoolId = toSandboxSchoolId(realSchool.id)
    const exists = await SchoolModel.exists({ id: demoSchoolId })
    if (!exists) return
    await provisionSandboxInternal(realSchool)
  },
}
