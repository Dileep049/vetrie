import { Router } from 'express'

// Super Admin
import tenantRoutes from './super-admin/tenant.routes.js'
import schoolRoutes from './super-admin/school.routes.js'
import planRoutes from './super-admin/plan.routes.js'
import subscriptionRoutes from './super-admin/subscription.routes.js'
import superAdminStatsRoutes from './super-admin/stats.routes.js'

// Access Control
import userRoutes from './access-control/user.routes.js'
import roleRoutes from './access-control/role.routes.js'
import auditLogRoutes from './access-control/auditLog.routes.js'
import accessControlRoutes from './access-control/accessControl.routes.js'

// School
import studentRoutes from './school/student.routes.js'
import uploadRoutes from './school/upload.routes.js'
import staffRoutes from './school/staff.routes.js'
import parentRoutes from './school/parent.routes.js'
import admissionRoutes from './school/admission.routes.js'
import admissionEnrollRoutes from './school/admissionEnroll.routes.js'
import schoolStatsRoutes from './school/schoolStats.routes.js'
import embedSettingsRoutes from './school/embedSettings.routes.js'
import campusTourRoutes from './school/campusTour.routes.js'
import parentVisitRoutes from './school/parentVisit.routes.js'
import applicationRoutes from './school/application.routes.js'
import smtpSettingsRoutes from './school/smtpSettings.routes.js'
import notificationRoutes from './school/notification.routes.js'
import notificationSettingsRoutes from './school/notificationSettings.routes.js'
import schoolClassRoutes from './school/schoolClass.routes.js'
import classSubjectRoutes from './school/classSubject.routes.js'
import locationRoutes from './school/location.routes.js'
import previousSchoolRoutes from './school/previousSchool.routes.js'
import studentAccessRoutes from './school/studentAccess.routes.js'
import academicMappingRoutes from './school/academicMapping.routes.js'
import familyRoutes from './school/family.routes.js'

// Academic setup
import {
  academicYearRoutes,
  bellScheduleRoutes,
  campusBlockRoutes,
  departmentRoutes,
  divisionRoutes,
  roomRoutes,
  staffDutyRoutes,
  subjectRoutes,
  workloadRoutes,
} from './academics/academicSetup.routes.js'

import {
  brandingRoutes,
  catalogRoutes,
  customFieldRoutes,
  profileRoutes,
  setupRoutes,
  setupTemplateRoutes,
} from './school/setup.routes.js'

// Academics
import timetableRoutes from './academics/timetable.routes.js'
import substitutionRoutes from './academics/substitution.routes.js'
import calendarEventRoutes from './academics/calendarEvent.routes.js'
import attendanceRoutes from './academics/attendance.routes.js'
import attendanceActionsRoutes from './academics/attendanceActions.routes.js'
import courseRoutes from './academics/course.routes.js'
import examRoutes from './academics/exam.routes.js'
import resultRoutes from './academics/result.routes.js'
import resultActionsRoutes from './academics/resultActions.routes.js'
import homeworkRoutes from './academics/homework.routes.js'
import assignmentRoutes from './academics/assignment.routes.js'

// Operations
import leaveRoutes from './operations/leave.routes.js'
import jobRoutes from './operations/job.routes.js'
import hrRequisitionRoutes from './hrms/hrRequisition.routes.js'
import offerLetterRoutes from './hrms/offerLetter.routes.js'
import performanceAnalyticsRoutes from './hrms/performanceAnalytics.routes.js'
import careersAdminRoutes from './hrms/careersAdmin.routes.js'
import staffAttendanceRoutes from './hrms/staffAttendance.routes.js'
import payrollRunRoutes from './operations/payrollRun.routes.js'
import payrollRunActionsRoutes from './operations/payrollRunActions.routes.js'
import payslipRoutes from './operations/payslip.routes.js'
import inventoryRoutes from './operations/inventory.routes.js'
import leadRoutes from './operations/lead.routes.js'

// Finance
import transactionRoutes from './finance/transaction.routes.js'
import feeStructureRoutes from './finance/feeStructure.routes.js'
import feePaymentRoutes from './finance/feePayment.routes.js'
import financeRoutes from './finance/finance.routes.js'

// Support
import supportTicketRoutes from './support/supportTicket.routes.js'
import supportTicketActionsRoutes from './support/supportTicketActions.routes.js'
import faqRoutes from './support/faq.routes.js'

// Platform
import dashboardRoutes from './dashboard.routes.js'

const router = Router()

// Super Admin
router.use('/super-admin/tenants', tenantRoutes)
router.use('/super-admin/schools', schoolRoutes)
router.use('/super-admin/plans', planRoutes)
router.use('/super-admin/subscriptions', subscriptionRoutes)
router.use('/super-admin/setup-templates', setupTemplateRoutes)
router.use('/super-admin', superAdminStatsRoutes)

// Access Control
router.use('/access-control/users', userRoutes)
router.use('/access-control/roles', roleRoutes)
router.use('/access-control/audit-logs', auditLogRoutes)
router.use('/access-control', accessControlRoutes)

// School
router.use('/school/students', studentRoutes)
router.use('/school/uploads', uploadRoutes)
router.use('/school/staff', staffRoutes)
router.use('/school/classes', schoolClassRoutes)
router.use('/school/class-subjects', classSubjectRoutes)
router.use('/school/locations', locationRoutes)
router.use('/school/previous-schools', previousSchoolRoutes)
router.use('/school/student-access', studentAccessRoutes)
router.use('/school/academic-mapping', academicMappingRoutes)
router.use('/school/families', familyRoutes)
router.use('/school/parents', parentRoutes)
router.use('/school/admissions', admissionRoutes)
router.use('/school/campus-tours', campusTourRoutes)
router.use('/school/parent-visits', parentVisitRoutes)
router.use('/school/applications', applicationRoutes)
router.use('/school/smtp-settings', smtpSettingsRoutes)
router.use('/school/notification-settings', notificationSettingsRoutes)
router.use('/notifications', notificationRoutes)
router.use('/school/embed-settings', embedSettingsRoutes)
router.use('/school/divisions', divisionRoutes)
router.use('/school/blocks', campusBlockRoutes)
router.use('/school/rooms', roomRoutes)
router.use('/school/departments', departmentRoutes)
router.use('/school/setup', setupRoutes)
router.use('/school-setup', setupRoutes)
router.use('/school/catalog', catalogRoutes)
router.use('/school/custom-fields', customFieldRoutes)
router.use('/school/profile', profileRoutes)
router.use('/school/branding', brandingRoutes)
router.use('/school', schoolStatsRoutes)

// School domain actions (legacy root paths used by frontend)
router.use('/', admissionEnrollRoutes)

// Academic setup
router.use('/academics/years', academicYearRoutes)
router.use('/academics/bell-schedules', bellScheduleRoutes)
router.use('/academics/subjects', subjectRoutes)
router.use('/academics/workload', workloadRoutes)
router.use('/academics/staff-duties', staffDutyRoutes)

// Academics
router.use('/academics/timetable', timetableRoutes)
router.use('/academics/substitutions', substitutionRoutes)
router.use('/academics/calendar', calendarEventRoutes)
router.use('/academics/attendance', attendanceRoutes)
router.use('/academics/courses', courseRoutes)
router.use('/academics/exams', examRoutes)
router.use('/academics/results', resultRoutes)
router.use('/academics/homework', homeworkRoutes)
router.use('/academics/assignments', assignmentRoutes)

// Academics domain actions
router.use('/attendance', attendanceActionsRoutes)
router.use('/', resultActionsRoutes)

// Operations
router.use('/operations/leaves', leaveRoutes)
router.use('/operations/jobs', jobRoutes)
router.use('/hrms/requisitions', hrRequisitionRoutes)
router.use('/hrms/offer-letter-template', offerLetterRoutes)
router.use('/hrms/performance-analytics', performanceAnalyticsRoutes)
router.use('/hrms/careers', careersAdminRoutes)
router.use('/hrms/staff-attendance', staffAttendanceRoutes)
router.use('/operations/payroll-runs', payrollRunRoutes)
router.use('/operations/payslips', payslipRoutes)
router.use('/operations/inventory', inventoryRoutes)
router.use('/operations/leads', leadRoutes)
router.use('/', payrollRunActionsRoutes)

// Finance
router.use('/finance/transactions', transactionRoutes)
router.use('/finance/fee-structures', feeStructureRoutes)
router.use('/finance/payments', feePaymentRoutes)
router.use('/finance', financeRoutes)

// Support
router.use('/support/tickets', supportTicketRoutes)
router.use('/', supportTicketActionsRoutes)
router.use('/faqs', faqRoutes)

// Dashboard
router.use('/dashboard', dashboardRoutes)

export default router
