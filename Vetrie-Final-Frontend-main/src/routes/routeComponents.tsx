import { lazy, Suspense } from 'react'
import { ProtectedRoute, PublicRoute } from '@/routes/ProtectedRoute'
import { PageLoader } from '@/components/ui'

export { AppLayout } from '@/layouts/AppLayout'
export { AuthLayout } from '@/layouts/AuthLayout'
export { ProtectedRoute, PublicRoute }

export const LoginPage = lazy(() => import('@/pages/auth/LoginPage'))
export const SchoolPortalLoginPage = lazy(() => import('@/pages/auth/SchoolPortalLoginPage'))
export const SetPasswordPage = lazy(() => import('@/pages/auth/SetPasswordPage'))
export const FirstLoginChangePasswordPage = lazy(() => import('@/pages/auth/FirstLoginChangePasswordPage'))
export const DashboardPage = lazy(() => import('@/pages/dashboard/DashboardPage'))
export const ThemesPage = lazy(() => import('@/pages/settings/ThemesPage'))
export const MobileNavSettingsPage = lazy(() => import('@/pages/settings/MobileNavSettingsPage'))
export const UsersPage = lazy(() => import('@/pages/settings/UsersPage'))
export const RolesPage = lazy(() => import('@/pages/settings/RolesPage'))
export const PermissionsPage = lazy(() => import('@/pages/settings/PermissionsPage'))
export const StudentDataAccessPage = lazy(() => import('@/pages/settings/StudentDataAccessPage'))
export const AuditLogsPage = lazy(() => import('@/pages/settings/AuditLogsPage'))
export const ProfilePage = lazy(() => import('@/pages/profile/ProfilePage'))
export const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))
export const SuperAdminOverviewPage = lazy(() => import('@/pages/super-admin/SuperAdminOverviewPage'))
export const TenantsPage = lazy(() => import('@/pages/super-admin/TenantsPage'))
export const SchoolsPage = lazy(() => import('@/pages/super-admin/SchoolsPage'))
export const PlansPage = lazy(() => import('@/pages/super-admin/PlansPage'))
export const SubscriptionsPage = lazy(() => import('@/pages/super-admin/SubscriptionsPage'))
export const SystemRegistryPage = lazy(() => import('@/pages/super-admin/SystemRegistryPage'))
export const StudentsPage = lazy(() => import('@/pages/students/StudentsPage'))
export const ClassesPage = lazy(() => import('@/pages/classes/ClassesPage'))
export const StudentHubLayout = lazy(() => import('@/pages/students/StudentHubLayout'))
export const StudentHubTabOutlet = lazy(() =>
  import('@/features/school/components/student-hub/StudentHubTabOutlet').then((m) => ({
    default: m.StudentHubTabOutlet,
  })),
)
export const MyStudentHubLayout = lazy(() => import('@/pages/students/MyStudentHubLayout'))
export const AcademicEnrollmentPage = lazy(() => import('@/pages/academics/AcademicEnrollmentPage'))
export const StaffPage = lazy(() => import('@/pages/staff/StaffPage'))
export const ParentsPage = lazy(() => import('@/pages/parents/ParentsPage'))
export const AdmissionsPage = lazy(() => import('@/pages/admissions/AdmissionsPage'))
export const TimetablePage = lazy(() => import('@/pages/timetable/TimetablePage'))
export const CalendarPage = lazy(() => import('@/pages/calendar/CalendarPage'))
export const AttendancePage = lazy(() => import('@/pages/attendance/AttendancePage'))
export const LMSPage = lazy(() => import('@/pages/lms/LMSPage'))
export const HRMSPage = lazy(() => import('@/pages/hrms/HRMSPage'))
export const HrPipelinePage = lazy(() => import('@/pages/hrms/HrPipelinePage'))
export const OfferLetterTemplatePage = lazy(() => import('@/pages/hrms/OfferLetterTemplatePage'))
export const PerformanceAnalyticsPage = lazy(() => import('@/pages/hrms/PerformanceAnalyticsPage'))
export const PayrollPage = lazy(() => import('@/pages/payroll/PayrollPage'))
export const InventoryPage = lazy(() => import('@/pages/inventory/InventoryPage'))
export const AccountsPage = lazy(() => import('@/pages/accounts/AccountsPage'))
export const FeesPage = lazy(() => import('@/pages/fees/FeesPage'))
export const ReportsPage = lazy(() => import('@/pages/reports/ReportsPage'))
export const AnalyticsPage = lazy(() => import('@/pages/analytics/AnalyticsPage'))
export const NotificationsPage = lazy(() => import('@/pages/notifications/NotificationsPage'))
export const ExamsPage = lazy(() => import('@/pages/exams/ExamsPage'))
export const ResultsPage = lazy(() => import('@/pages/results/ResultsPage'))
export const HomeworkPage = lazy(() => import('@/pages/homework/HomeworkPage'))
export const AssignmentsPage = lazy(() => import('@/pages/assignments/AssignmentsPage'))
export const HelpPage = lazy(() => import('@/pages/help/HelpPage'))
export const EmbedEnquiryPage = lazy(() => import('@/pages/embed/EmbedEnquiryPage'))
export const EmbedApplicationPage = lazy(() => import('@/pages/embed/EmbedApplicationPage'))
export const EmbedCareersPage = lazy(() => import('@/pages/embed/EmbedCareersPage'))
export const OfferResponsePage = lazy(() => import('@/pages/hrms/OfferResponsePage'))
export const ApplicationsPage = lazy(() => import('@/pages/admissions/ApplicationsPage'))
export const EmailSmtpPage = lazy(() => import('@/pages/settings/EmailSmtpPage'))
export const CareersFormConfigPage = lazy(() => import('@/pages/hrms/CareersFormConfigPage'))
export const MyLeavePage = lazy(() => import('@/pages/hrms/MyLeavePage'))
export const StaffAttendancePage = lazy(() => import('@/pages/hrms/StaffAttendancePage'))
export const NotificationSettingsPage = lazy(() => import('@/pages/settings/NotificationSettingsPage'))
export const SetupWizardPage = lazy(() => import('@/pages/setup/SetupWizardPage'))
export const SetupTemplatesPage = lazy(() => import('@/pages/super-admin/SetupTemplatesPage'))
export const AcademicSettingsPage = lazy(() => import('@/pages/settings/AcademicSettingsPage'))
export const CatalogSettingsPage = lazy(() => import('@/pages/settings/CatalogSettingsPage'))
export const CustomFieldsSettingsPage = lazy(() => import('@/pages/settings/CustomFieldsSettingsPage'))
export const BrandingSettingsPage = lazy(() => import('@/pages/settings/BrandingSettingsPage'))

export function LazyPage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>
}

export function SuperAdminRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute roles={['super_admin']}>
      <LazyPage>{children}</LazyPage>
    </ProtectedRoute>
  )
}

export function AdminRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute roles={['admin', 'super_admin']}>
      <LazyPage>{children}</LazyPage>
    </ProtectedRoute>
  )
}

export function RoleRoute({ roles, children }: { roles: string[]; children?: React.ReactNode }) {
  return (
    <ProtectedRoute roles={roles}>
      <LazyPage>{children}</LazyPage>
    </ProtectedRoute>
  )
}
