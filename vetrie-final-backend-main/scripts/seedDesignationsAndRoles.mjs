import 'dotenv/config'
import mongoose from 'mongoose'

const TENANT_ID = 'tenant-001'
const SCHOOL_ID = 'school-001'

function modulePerms(modules, actions = ['read', 'create', 'update', 'delete']) {
  return modules.flatMap((m) => actions.map((a) => `${m}.${a}`))
}

const RBAC_ROLES = [
  {
    id: 'role-super-admin',
    name: 'Super Admin',
    slug: 'super_admin',
    description: 'Platform super administrator',
    permissions: ['*.*'],
    isSystem: true,
  },
  {
    id: 'role-admin',
    name: 'Admin',
    slug: 'admin',
    description: 'Full school administration access',
    permissions: ['*.*'],
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-principal',
    name: 'Principal',
    slug: 'principal',
    description: 'Head of School / Principal — admissions approval, staff requisitions, academics overview, and school leadership',
    permissions: modulePerms(
      [
        'dashboard', 'admissions', 'student', 'parent', 'staff', 'hrms', 'recruitment',
        'attendance', 'exams', 'results', 'timetable', 'calendar', 'classes',
        'assignment', 'reports', 'analytics', 'notifications', 'profile',
      ],
      ['read', 'create', 'update', 'export', 'approve', 'manage'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-hod',
    name: 'HOD',
    slug: 'hod',
    description: 'Dean / Programme Coordinator / Head of Department — curriculum coordination, staff requisitions, and department academics',
    permissions: modulePerms(
      [
        'dashboard', 'hrms', 'recruitment', 'staff', 'student', 'classes', 'assignment',
        'attendance', 'timetable', 'calendar', 'exams', 'results', 'notifications', 'profile',
      ],
      ['read', 'create', 'update', 'export'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-teacher',
    name: 'Teacher',
    slug: 'teacher',
    description: 'Academic and classroom management (Homeroom Teacher, Subject Facilitator, Specialist, TA)',
    permissions: modulePerms(
      ['dashboard', 'student', 'classes', 'attendance', 'homework', 'assignment', 'exams', 'results', 'lms', 'timetable', 'calendar', 'profile'],
      ['read', 'create', 'update', 'export'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-accountant',
    name: 'Accountant',
    slug: 'accountant',
    description: 'Bursar / Finance Controller — payroll, fee accounting, vendors, and financial reports',
    permissions: modulePerms(
      ['dashboard', 'accounts', 'fees', 'payroll', 'vendors', 'reports', 'analytics', 'profile'],
      ['read', 'create', 'update', 'delete', 'export', 'approve'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-accounts',
    name: 'Accounts',
    slug: 'accounts',
    description: 'Financial and fee management',
    permissions: modulePerms(
      ['dashboard', 'accounts', 'fees', 'vendors', 'reports', 'analytics', 'profile'],
      ['read', 'create', 'update', 'delete', 'export', 'approve'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-counsellor',
    name: 'Counsellor',
    slug: 'counsellor',
    description: 'SENCO and University & Career Counsellor — student support, admissions guidance, and parent liaison',
    permissions: modulePerms(
      ['dashboard', 'student', 'parent', 'admissions', 'calendar', 'reports', 'notifications', 'profile'],
      ['read', 'create', 'update', 'export'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-hr',
    name: 'HR Manager',
    slug: 'hr',
    description: 'Human resources and staff management',
    permissions: modulePerms(
      ['dashboard', 'staff', 'hrms', 'payroll', 'leave', 'recruitment', 'attendance', 'profile'],
      ['read', 'create', 'update', 'delete', 'export', 'approve', 'manage'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-staff',
    name: 'Staff',
    slug: 'staff',
    description: 'General office and administrative staff',
    permissions: modulePerms(
      ['dashboard', 'student', 'parent', 'admissions', 'attendance', 'calendar', 'notifications', 'profile'],
      ['read', 'create', 'update'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-crm',
    name: 'CRE',
    slug: 'crm',
    description: 'Counsellor Relations Executive — admissions pipeline from enquiry to enrollment',
    permissions: modulePerms(
      ['dashboard', 'admissions', 'parent', 'student', 'reports', 'profile'],
      ['read', 'create', 'update', 'delete', 'export', 'manage'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-parent',
    name: 'Parent',
    slug: 'parent',
    description: 'Parent portal access',
    permissions: modulePerms(
      ['dashboard', 'student', 'attendance', 'homework', 'assignment', 'exams', 'results', 'fees', 'calendar', 'notifications', 'profile'],
      ['read'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
  {
    id: 'role-student',
    name: 'Student',
    slug: 'student',
    description: 'Student portal access',
    permissions: modulePerms(
      ['dashboard', 'attendance', 'homework', 'assignment', 'exams', 'results', 'lms', 'timetable', 'calendar', 'profile'],
      ['read'],
    ),
    isSystem: true,
    tenantId: TENANT_ID,
  },
]

const DESIGNATION_SPECS = [
  // 1. Executive Leadership
  { label: 'Head of School', code: 'HOS', meta: { category: 'Executive Leadership', defaultRole: 'principal', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Deputy Head of School', code: 'DHOS', meta: { category: 'Executive Leadership', defaultRole: 'principal', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Dean of Studies', code: 'DOS', meta: { category: 'Executive Leadership', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },

  // 2. Programme Coordinators
  { label: 'IB PYP Coordinator', code: 'PYP-COORD', meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'IB MYP Coordinator', code: 'MYP-COORD', meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'IBDP Coordinator', code: 'IBDP-COORD', meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Cambridge IGCSE Coordinator', code: 'IGCSE-COORD', meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Assessment & Examinations Officer', code: 'AEO', meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },

  // 3. Teaching & Specialists
  { label: 'Homeroom Teacher', code: 'HRT', meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Subject Facilitator', code: 'SF', meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Teaching Assistant', code: 'TA', meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' } },
  { label: 'EAL Specialist', code: 'EAL', meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' } },
  { label: 'SENCO', code: 'SENCO', meta: { category: 'Teaching & Specialists', defaultRole: 'counsellor', staffCategory: 'academic', department: 'Academics' } },
  { label: 'University & Career Counsellor', code: 'UCC', meta: { category: 'Teaching & Specialists', defaultRole: 'counsellor', staffCategory: 'academic', department: 'Academics' } },

  // 4. Administration & Finance
  { label: 'Bursar / Finance Controller', code: 'BFC', meta: { category: 'Administration & Finance', defaultRole: 'accountant', staffCategory: 'non_academic', department: 'Finance' } },
  { label: 'Admissions Officer', code: 'AO', meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' } },
  { label: 'Parent Relations Officer', code: 'PRO', meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' } },
  { label: 'EdTech & Systems Manager', code: 'ETSM', meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'IT' } },

  // Standard school designations
  { label: 'Head of Section', code: 'SEC-HEAD', meta: { category: 'Academic Leadership', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Coordinator', code: 'COORD', meta: { category: 'Academic Leadership', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Supervisor', code: 'SUP', meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' } },
  { label: 'Admin Officer', code: 'ADMIN-OFF', meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' } },
]

function buildCatalogItems() {
  return DESIGNATION_SPECS.map((d, order) => ({
    id: `des-${d.code.toLowerCase()}`,
    label: d.label,
    code: d.code,
    active: true,
    order,
    meta: d.meta,
  }))
}

async function run() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI missing in .env')
  await mongoose.connect(process.env.MONGODB_URI)
  const db = mongoose.connection.db
  const now = new Date().toISOString()

  // 1. Upsert RBAC Roles
  const rolesCol = db.collection('roles')
  for (const r of RBAC_ROLES) {
    await rolesCol.updateOne(
      { id: r.id },
      {
        $set: {
          ...r,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
        },
      },
      { upsert: true },
    )
  }

  // 2. Update school_catalogs designations (merge standard + international designations, keeping custom items if any)
  const catCol = db.collection('school_catalogs')
  const catalogs = await catCol.find({ schoolId: SCHOOL_ID }).toArray()
  const standardAndIntl = buildCatalogItems()
  const knownLabels = new Set(standardAndIntl.map((i) => i.label.toLowerCase()))

  for (const cat of catalogs) {
    const existingList = Array.isArray(cat.designations) ? cat.designations : []
    const customExtras = existingList
      .filter((item) => item && !knownLabels.has(String(item.label || '').trim().toLowerCase()))
      .map((item, idx) => ({
        ...item,
        order: standardAndIntl.length + idx,
      }))
    const merged = [...standardAndIntl, ...customExtras]
    await catCol.updateOne(
      { _id: cat._id },
      { $set: { designations: merged, updatedAt: now } },
    )
  }

  // 3. Ensure existing 8 faculty have systemRole & designationCategory initialized if unset, keeping staffCategory='academic'
  const staffCol = db.collection('staff')
  const academicFaculty = await staffCol
    .find({ tenantId: TENANT_ID, schoolId: SCHOOL_ID, staffCategory: 'academic' })
    .toArray()

  for (const s of academicFaculty) {
    if (!s.systemRole || !s.designationCategory) {
      await staffCol.updateOne(
        { _id: s._id },
        {
          $set: {
            systemRole: s.systemRole || 'teacher',
            designationCategory: s.designationCategory || 'Teaching & Specialists',
            updatedAt: now,
          },
        },
      )
    }
  }

  const finalRoles = await rolesCol
    .find({})
    .project({ id: 1, name: 1, slug: 1, isSystem: 1 })
    .toArray()
  const updatedCat = await catCol.findOne({ schoolId: SCHOOL_ID })
  const finalFaculty = await staffCol
    .find({ tenantId: TENANT_ID, schoolId: SCHOOL_ID, staffCategory: 'academic' })
    .project({ id: 1, firstName: 1, lastName: 1, designation: 1, staffCategory: 1, systemRole: 1 })
    .toArray()

  console.log('\n=== RBAC Roles in MongoDB ===')
  console.table(finalRoles.map((r) => ({ id: r.id, slug: r.slug, name: r.name, system: r.isSystem })))
  console.log('\n=== Seeded Staff Designations in School Catalog ===')
  console.table(
    (updatedCat?.designations ?? []).map((d) => ({
      code: d.code,
      label: d.label,
      category: d.meta?.category,
      defaultRole: d.meta?.defaultRole,
      staffCategory: d.meta?.staffCategory,
    })),
  )
  console.log('\n=== Intact Academic Faculty ===')
  console.table(
    finalFaculty.map((f) => ({
      id: f.id,
      name: `${f.firstName} ${f.lastName || ''}`.trim(),
      designation: f.designation,
      staffCategory: f.staffCategory,
      systemRole: f.systemRole,
    })),
  )

  await mongoose.disconnect()
}

run().catch((err) => {
  console.error('seedDesignationsAndRoles failed:', err)
  process.exit(1)
})
