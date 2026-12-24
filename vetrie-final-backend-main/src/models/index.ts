/** Barrel re-exports — each model lives in its own file with an explicit Mongoose schema. */

export { User, type IUser } from './User.js'
export { Role, type IRole } from './Role.js'

export { TenantModel, type ITenant } from './Tenant.js'
export { SchoolModel, type ISchool } from './School.js'
export { PlanModel, type IPlan } from './Plan.js'
export { SubscriptionModel, type ISubscription } from './Subscription.js'
export { AuditLogModel, type IAuditLog } from './AuditLog.js'

export { StudentModel, type IStudent } from './Student.js'
export { StudentParentLinkModel, type IStudentParentLink, type ParentRelationshipType } from './StudentParentLink.js'
export { StudentTimelineEventModel, type IStudentTimelineEvent } from './StudentTimelineEvent.js'
export { StaffModel, type IStaff } from './Staff.js'
export { StaffAppraisalModel, type IStaffAppraisal } from './StaffAppraisal.js'
export { ParentModel, type IParent } from './Parent.js'
export { FamilyModel, type IFamily } from './Family.js'
export { ParentVisitModel, type IParentVisit } from './ParentVisit.js'
export { AdmissionModel, type IAdmission } from './Admission.js'
export { CampusTourModel, type ICampusTour } from './CampusTour.js'
export { ApplicationFormConfigModel, type IApplicationFormConfig } from './ApplicationFormConfig.js'
export { CustomLocationModel, type ICustomLocation } from './CustomLocation.js'
export { PreviousSchoolModel, type IPreviousSchool } from './PreviousSchool.js'
export {
  StudentSubjectEnrollmentModel,
  type IStudentSubjectEnrollment,
} from './StudentSubjectEnrollment.js'
export { GradebookMembershipModel, type IGradebookMembership } from './GradebookMembership.js'
export {
  StudentEnrollmentHistoryModel,
  type IStudentEnrollmentHistory,
} from './StudentEnrollmentHistory.js'
export {
  StudentDataAccessPolicyModel,
  type IStudentDataAccessPolicy,
} from './StudentDataAccessPolicy.js'
export {
  StudentAccessAuditLogModel,
  type IStudentAccessAuditLog,
} from './StudentAccessAuditLog.js'

export { TimetableModel, type ITimetableSlot } from './Timetable.js'
export {
  TimetableVersionModel,
  type ITimetableVersion,
  type TimetableVersionStatus,
} from './TimetableVersion.js'
export {
  TimetableAuditLogModel,
  type ITimetableAuditLog,
  type TimetableAuditAction,
} from './TimetableAuditLog.js'
export {
  TimetableGenerationJobModel,
  type ITimetableGenerationJob,
  type GenerationJobStatus,
  type IGenerationQualitySummary,
  type IUnplacedLesson,
} from './TimetableGenerationJob.js'
export {
  SubstitutionRequestModel,
  type ISubstitutionRequest,
  type SubstitutionSource,
  type SubstitutionStatus,
} from './SubstitutionRequest.js'
export {
  SubstitutionDeliveryRecordModel,
  type ISubstitutionDeliveryRecord,
} from './SubstitutionDeliveryRecord.js'
export { CalendarModel, type ICalendarEvent } from './CalendarEvent.js'
export { AttendanceModel, type IAttendance } from './Attendance.js'
export { CourseModel, type ICourse } from './Course.js'
export { ExamModel, type IExam } from './Exam.js'
export { ResultModel, type IResult } from './Result.js'
export { HomeworkModel, type IHomework } from './Homework.js'
export { AssignmentModel, type IAssignment } from './Assignment.js'
export { AssignmentSubmissionModel, type IAssignmentSubmission } from './AssignmentSubmission.js'
export { SchoolClassModel, type ISchoolClass, type IClassSection } from './SchoolClass.js'
export {
  ClassSubjectAssignmentModel,
  type IClassSubjectAssignment,
} from './ClassSubjectAssignment.js'

export { AcademicYearModel, type IAcademicYear } from './AcademicYear.js'
export { BellScheduleModel, type IBellSchedule } from './BellSchedule.js'
export { DivisionModel, type IDivision } from './Division.js'
export { CampusBlockModel, type ICampusBlock } from './CampusBlock.js'
export { RoomModel, type IRoom } from './Room.js'
export { DepartmentModel, type IDepartment } from './Department.js'
export { SubjectModel, type ISubject } from './Subject.js'
export { SubjectWorkloadModel, type ISubjectWorkload } from './SubjectWorkload.js'
export { SchoolCatalogModel, type ISchoolCatalog } from './SchoolCatalog.js'
export { SetupTemplateModel, type ISetupTemplate } from './SetupTemplate.js'
export { SchoolSetupModel, type ISchoolSetup } from './SchoolSetup.js'
export {
  CustomFieldDefinitionModel,
  type ICustomFieldDefinition,
} from './CustomFieldDefinition.js'

export { LeaveModel, type ILeaveRequest } from './Leave.js'
export { JobModel, type IJobPosting } from './Job.js'
export { HrRequisitionModel, type IHrRequisition } from './HrRequisition.js'
export { HrApplicationFormConfigModel, type IHrApplicationFormConfig } from './HrApplicationFormConfig.js'
export { OfferLetterTemplateModel, type IOfferLetterTemplate } from './OfferLetterTemplate.js'
export { PayrollRunModel, type IPayrollRun } from './PayrollRun.js'
export { PayslipModel, type IPayslip } from './Payslip.js'
export { InventoryModel, type IInventoryItem } from './Inventory.js'
export { LeadModel, type ILead } from './Lead.js'
export { StaffAttendanceModel, type IStaffAttendance } from './StaffAttendance.js'
export { NotificationModel, type INotification } from './Notification.js'
export { StudentLeaveModel, type IStudentLeave } from './StudentLeave.js'

export { TransactionModel, type ITransaction } from './Transaction.js'
export { FeeStructureModel, type IFeeStructure } from './FeeStructure.js'
export { FeePaymentModel, type IFeePayment } from './FeePayment.js'

export { SupportTicketModel, type ISupportTicket } from './SupportTicket.js'

export {
  type BaseEntity,
  type EntityDocument,
  withTimestamps,
  createEntityModel,
} from './base.js'
