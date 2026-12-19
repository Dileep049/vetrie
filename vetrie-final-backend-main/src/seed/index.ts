/**
 * Database seed — imports mock data from the frontend feature modules
 * and creates User accounts with bcrypt-hashed passwords.
 */
import { connectDatabase, disconnectDatabase } from '../config/database.js'
import { connectRedis, disconnectRedis } from '../config/redis.js'
import { logger } from '../config/logger.js'
import { User } from '../models/User.js'
import { Role } from '../models/Role.js'
import { authService } from '../services/auth.service.js'
import { ACCOUNTS, SEEDED_MANAGED_USER_PASSWORD } from './accounts.js'
import {
  TenantModel, SchoolModel, PlanModel, SubscriptionModel,
  StudentModel, StaffModel, StaffAppraisalModel, ParentModel, AdmissionModel,
  TimetableModel, CalendarModel, AttendanceModel, CourseModel,
  ExamModel, ResultModel, HomeworkModel, AssignmentModel,
  LeaveModel, JobModel, PayrollRunModel, PayslipModel, InventoryModel, LeadModel,
  TransactionModel, FeeStructureModel, FeePaymentModel, SupportTicketModel,
  AuditLogModel,
} from '../models/index.js'

async function seedCollection(Model: { deleteMany: (f: object) => Promise<unknown>; insertMany: (d: unknown[]) => Promise<unknown> }, data: unknown[]) {
  if (data.length === 0) return
  await Model.deleteMany({})
  await Model.insertMany(data)
}

async function main() {
  await connectDatabase()
  await connectRedis()

  logger.info('Seeding database...')

  const now = new Date().toISOString()
  await Role.deleteMany({})
  await Role.create({
    id: 'role-super-admin',
    name: 'Super Admin',
    slug: 'super_admin',
    description: 'Platform super administrator',
    permissions: ['*.*'],
    isSystem: true,
    createdAt: now,
    updatedAt: now,
  })
  const { INITIAL_ROLES, INITIAL_USERS, INITIAL_AUDIT_LOGS } = await import('../../../Vetrie-Final-Frontend-main/src/features/access-control/data/mockData.js')
  await Role.insertMany(INITIAL_ROLES)
  const [
    { INITIAL_TENANTS, INITIAL_SCHOOLS, INITIAL_PLANS, INITIAL_SUBSCRIPTIONS },
    { INITIAL_STUDENTS, INITIAL_STAFF, INITIAL_PARENTS, INITIAL_ADMISSIONS, INITIAL_STAFF_APPRAISALS },
    { INITIAL_TIMETABLE, INITIAL_CALENDAR_EVENTS, INITIAL_ATTENDANCE, INITIAL_COURSES, INITIAL_EXAMS, INITIAL_RESULTS, INITIAL_HOMEWORK, INITIAL_ASSIGNMENTS },
    { INITIAL_LEAVE_REQUESTS, INITIAL_JOB_POSTINGS, INITIAL_PAYROLL_RUNS, INITIAL_PAYSLIPS, INITIAL_INVENTORY, INITIAL_LEADS },
    { INITIAL_TRANSACTIONS, INITIAL_FEE_STRUCTURES, INITIAL_FEE_PAYMENTS },
    { INITIAL_TICKETS },
  ] = await Promise.all([
    import('../../../Vetrie-Final-Frontend-main/src/features/super-admin/data/mockData.js'),
    import('../../../Vetrie-Final-Frontend-main/src/features/school/data/mockData.js'),
    import('../../../Vetrie-Final-Frontend-main/src/features/academics/data/mockData.js'),
    import('../../../Vetrie-Final-Frontend-main/src/features/operations/data/mockData.js'),
    import('../../../Vetrie-Final-Frontend-main/src/features/finance/data/mockData.js'),
    import('../../../Vetrie-Final-Frontend-main/src/features/support/data/mockData.js'),
  ])
  await seedCollection(TenantModel, INITIAL_TENANTS)
  await seedCollection(SchoolModel, INITIAL_SCHOOLS)
  await seedCollection(PlanModel, INITIAL_PLANS)
  await seedCollection(SubscriptionModel, INITIAL_SUBSCRIPTIONS)
  await seedCollection(StudentModel, INITIAL_STUDENTS)
  await seedCollection(StaffModel, INITIAL_STAFF)
  await seedCollection(StaffAppraisalModel, INITIAL_STAFF_APPRAISALS ?? [])
  await seedCollection(ParentModel, INITIAL_PARENTS)
  await seedCollection(AdmissionModel, INITIAL_ADMISSIONS)
  await seedCollection(TimetableModel, INITIAL_TIMETABLE)
  await seedCollection(CalendarModel, INITIAL_CALENDAR_EVENTS)
  await seedCollection(AttendanceModel, INITIAL_ATTENDANCE)
  await seedCollection(CourseModel, INITIAL_COURSES)
  await seedCollection(ExamModel, INITIAL_EXAMS)
  await seedCollection(ResultModel, INITIAL_RESULTS)
  await seedCollection(HomeworkModel, INITIAL_HOMEWORK)
  await seedCollection(AssignmentModel, INITIAL_ASSIGNMENTS)
  await seedCollection(LeaveModel, INITIAL_LEAVE_REQUESTS)
  await seedCollection(JobModel, INITIAL_JOB_POSTINGS)
  await seedCollection(PayrollRunModel, INITIAL_PAYROLL_RUNS)
  await seedCollection(PayslipModel, INITIAL_PAYSLIPS)
  await seedCollection(InventoryModel, INITIAL_INVENTORY)
  await seedCollection(LeadModel, INITIAL_LEADS)
  await seedCollection(TransactionModel, INITIAL_TRANSACTIONS)
  await seedCollection(FeeStructureModel, INITIAL_FEE_STRUCTURES)
  await seedCollection(FeePaymentModel, INITIAL_FEE_PAYMENTS)
  await seedCollection(SupportTicketModel, INITIAL_TICKETS)
  await seedCollection(AuditLogModel, INITIAL_AUDIT_LOGS)

  await User.deleteMany({})
  for (const account of ACCOUNTS) {
    const managed = INITIAL_USERS.find((u: { email: string }) => u.email === account.email)
    await authService.createUserWithPassword({
      id: managed?.id ?? `usr-${account.email.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      email: account.email,
      password: account.password,
      firstName: account.firstName,
      lastName: account.lastName,
      role: account.role,
      roleId: account.roleId,
      tenantId: account.tenantId,
      schoolId: account.schoolId,
      schoolName: account.schoolName,
      permissions: managed?.permissions ?? ['*.*'],
    })
  }

  // Seed managed users from access control (without duplicate emails)
  for (const u of INITIAL_USERS) {
    const exists = await User.findOne({ email: u.email })
    if (!exists) {
      await authService.createUserWithPassword({
        id: u.id,
        email: u.email,
        password: SEEDED_MANAGED_USER_PASSWORD,
        firstName: u.firstName,
        lastName: u.lastName,
        role: u.role,
        roleId: u.roleId,
        tenantId: u.tenantId,
        schoolId: u.schoolId,
        schoolName: u.schoolName,
        permissions: u.permissions,
      })
    }
  }

  logger.info('Seed completed successfully')
  await disconnectDatabase()
  await disconnectRedis()
  process.exit(0)
}

main().catch((err) => {
  logger.error('Seed failed', err)
  process.exit(1)
})
