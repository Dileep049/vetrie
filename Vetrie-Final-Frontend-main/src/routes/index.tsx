import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { ProtectedRoute, PublicRoute } from '@/routes/ProtectedRoute'
import { PageLoader } from '@/components/ui'

const LoginPage = lazy(() => import('@/pages/auth/LoginPage'))
const DashboardPage = lazy(() => import('@/pages/dashboard/DashboardPage'))
const ThemesPage = lazy(() => import('@/pages/settings/ThemesPage'))
const MobileNavSettingsPage = lazy(() => import('@/pages/settings/MobileNavSettingsPage'))
const UsersPage = lazy(() => import('@/pages/settings/UsersPage'))
const RolesPage = lazy(() => import('@/pages/settings/RolesPage'))
const PermissionsPage = lazy(() => import('@/pages/settings/PermissionsPage'))
const AuditLogsPage = lazy(() => import('@/pages/settings/AuditLogsPage'))
const ProfilePage = lazy(() => import('@/pages/profile/ProfilePage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))
const SuperAdminOverviewPage = lazy(() => import('@/pages/super-admin/SuperAdminOverviewPage'))
const TenantsPage = lazy(() => import('@/pages/super-admin/TenantsPage'))
const SchoolsPage = lazy(() => import('@/pages/super-admin/SchoolsPage'))
const PlansPage = lazy(() => import('@/pages/super-admin/PlansPage'))
const SubscriptionsPage = lazy(() => import('@/pages/super-admin/SubscriptionsPage'))
const SystemRegistryPage = lazy(() => import('@/pages/super-admin/SystemRegistryPage'))
const StudentsPage = lazy(() => import('@/pages/students/StudentsPage'))
const ClassesPage = lazy(() => import('@/pages/classes/ClassesPage'))
const StudentHubLayout = lazy(() => import('@/pages/students/StudentHubLayout'))
const StudentHubTabOutlet = lazy(() => import('@/features/school/components/student-hub/StudentHubTabOutlet').then((m) => ({ default: m.StudentHubTabOutlet })))
const MyStudentHubLayout = lazy(() => import('@/pages/students/MyStudentHubLayout'))
const AcademicEnrollmentPage = lazy(() => import('@/pages/academics/AcademicEnrollmentPage'))
const StaffPage = lazy(() => import('@/pages/staff/StaffPage'))
const ParentsPage = lazy(() => import('@/pages/parents/ParentsPage'))
const AdmissionsPage = lazy(() => import('@/pages/admissions/AdmissionsPage'))
const TimetablePage = lazy(() => import('@/pages/timetable/TimetablePage'))
const CalendarPage = lazy(() => import('@/pages/calendar/CalendarPage'))
const AttendancePage = lazy(() => import('@/pages/attendance/AttendancePage'))
const LMSPage = lazy(() => import('@/pages/lms/LMSPage'))
const HRMSPage = lazy(() => import('@/pages/hrms/HRMSPage'))
const HrPipelinePage = lazy(() => import('@/pages/hrms/HrPipelinePage'))
const OfferLetterTemplatePage = lazy(() => import('@/pages/hrms/OfferLetterTemplatePage'))
const PerformanceAnalyticsPage = lazy(() => import('@/pages/hrms/PerformanceAnalyticsPage'))
const PayrollPage = lazy(() => import('@/pages/payroll/PayrollPage'))
const InventoryPage = lazy(() => import('@/pages/inventory/InventoryPage'))
const AccountsPage = lazy(() => import('@/pages/accounts/AccountsPage'))
const FeesPage = lazy(() => import('@/pages/fees/FeesPage'))
const ReportsPage = lazy(() => import('@/pages/reports/ReportsPage'))
const AnalyticsPage = lazy(() => import('@/pages/analytics/AnalyticsPage'))
const NotificationsPage = lazy(() => import('@/pages/notifications/NotificationsPage'))
const ExamsPage = lazy(() => import('@/pages/exams/ExamsPage'))
const ResultsPage = lazy(() => import('@/pages/results/ResultsPage'))
const HomeworkPage = lazy(() => import('@/pages/homework/HomeworkPage'))
const AssignmentsPage = lazy(() => import('@/pages/assignments/AssignmentsPage'))
const HelpPage = lazy(() => import('@/pages/help/HelpPage'))
const EmbedEnquiryPage = lazy(() => import('@/pages/embed/EmbedEnquiryPage'))
const EmbedApplicationPage = lazy(() => import('@/pages/embed/EmbedApplicationPage'))
const EmbedCareersPage = lazy(() => import('@/pages/embed/EmbedCareersPage'))
const OfferResponsePage = lazy(() => import('@/pages/hrms/OfferResponsePage'))
const ApplicationsPage = lazy(() => import('@/pages/admissions/ApplicationsPage'))
const EmailSmtpPage = lazy(() => import('@/pages/settings/EmailSmtpPage'))
const CareersFormConfigPage = lazy(() => import('@/pages/hrms/CareersFormConfigPage'))
const MyLeavePage = lazy(() => import('@/pages/hrms/MyLeavePage'))
const StaffAttendancePage = lazy(() => import('@/pages/hrms/StaffAttendancePage'))
const NotificationSettingsPage = lazy(() => import('@/pages/settings/NotificationSettingsPage'))
const SetupWizardPage = lazy(() => import('@/pages/setup/SetupWizardPage'))
const SetupTemplatesPage = lazy(() => import('@/pages/super-admin/SetupTemplatesPage'))
const AcademicSettingsPage = lazy(() => import('@/pages/settings/AcademicSettingsPage'))
const CatalogSettingsPage = lazy(() => import('@/pages/settings/CatalogSettingsPage'))
const CustomFieldsSettingsPage = lazy(() => import('@/pages/settings/CustomFieldsSettingsPage'))
const BrandingSettingsPage = lazy(() => import('@/pages/settings/BrandingSettingsPage'))

const SCHOOL_SETUP_ROLES = ['admin', 'principal', 'super_admin']

function LazyPage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>
}

function SuperAdminRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute roles={['super_admin']}>
      <LazyPage>{children}</LazyPage>
    </ProtectedRoute>
  )
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute roles={['admin', 'super_admin']}>
      <LazyPage>{children}</LazyPage>
    </ProtectedRoute>
  )
}

function RoleRoute({ roles, children }: { roles: string[]; children: React.ReactNode }) {
  return (
    <ProtectedRoute roles={roles}>
      <LazyPage>{children}</LazyPage>
    </ProtectedRoute>
  )
}

export const router = createBrowserRouter([
  {
    path: '/login',
    element: (
      <PublicRoute>
        <AuthLayout>
          <LazyPage>
            <LoginPage />
          </LazyPage>
        </AuthLayout>
      </PublicRoute>
    ),
  },
  {
    path: '/embed/enquiry',
    element: (
      <LazyPage>
        <EmbedEnquiryPage />
      </LazyPage>
    ),
  },
  {
    path: '/embed/application',
    element: (
      <LazyPage>
        <EmbedApplicationPage />
      </LazyPage>
    ),
  },
  {
    path: '/embed/careers',
    element: (
      <LazyPage>
        <EmbedCareersPage />
      </LazyPage>
    ),
  },
  {
    path: '/offer-response',
    element: (
      <LazyPage>
        <OfferResponsePage />
      </LazyPage>
    ),
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      {
        path: 'dashboard',
        element: (
          <LazyPage>
            <DashboardPage />
          </LazyPage>
        ),
      },
      {
        path: 'super-admin',
        element: (
          <SuperAdminRoute>
            <SuperAdminOverviewPage />
          </SuperAdminRoute>
        ),
      },
      {
        path: 'super-admin/tenants',
        element: (
          <SuperAdminRoute>
            <TenantsPage />
          </SuperAdminRoute>
        ),
      },
      {
        path: 'super-admin/schools',
        element: (
          <SuperAdminRoute>
            <SchoolsPage />
          </SuperAdminRoute>
        ),
      },
      {
        path: 'super-admin/plans',
        element: (
          <SuperAdminRoute>
            <PlansPage />
          </SuperAdminRoute>
        ),
      },
      {
        path: 'super-admin/subscriptions',
        element: (
          <SuperAdminRoute>
            <SubscriptionsPage />
          </SuperAdminRoute>
        ),
      },
      {
        path: 'super-admin/system-registry',
        element: (
          <SuperAdminRoute>
            <LazyPage>
              <SystemRegistryPage />
            </LazyPage>
          </SuperAdminRoute>
        ),
      },
      {
        path: 'super-admin/setup-templates',
        element: (
          <SuperAdminRoute>
            <SetupTemplatesPage />
          </SuperAdminRoute>
        ),
      },
      {
        path: 'setup',
        element: (
          <RoleRoute roles={SCHOOL_SETUP_ROLES}>
            <SetupWizardPage />
          </RoleRoute>
        ),
      },
      {
        path: 'settings/academic/:section?',
        element: (
          <RoleRoute roles={[...SCHOOL_SETUP_ROLES, 'hod']}>
            <AcademicSettingsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'settings/catalog',
        element: (
          <RoleRoute roles={SCHOOL_SETUP_ROLES}>
            <CatalogSettingsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'settings/custom-fields',
        element: (
          <RoleRoute roles={SCHOOL_SETUP_ROLES}>
            <CustomFieldsSettingsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'settings/branding',
        element: (
          <RoleRoute roles={SCHOOL_SETUP_ROLES}>
            <BrandingSettingsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'settings/themes',
        element: (
          <LazyPage>
            <ThemesPage />
          </LazyPage>
        ),
      },
      {
        path: 'settings/email',
        element: (
          <AdminRoute>
            <EmailSmtpPage />
          </AdminRoute>
        ),
      },
      {
        path: 'settings/notifications',
        element: (
          <RoleRoute roles={['admin', 'principal', 'super_admin']}>
            <NotificationSettingsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'settings/mobile-nav',
        element: (
          <LazyPage>
            <MobileNavSettingsPage />
          </LazyPage>
        ),
      },
      {
        path: 'settings/users',
        element: (
          <AdminRoute>
            <UsersPage />
          </AdminRoute>
        ),
      },
      {
        path: 'settings/roles',
        element: (
          <AdminRoute>
            <RolesPage />
          </AdminRoute>
        ),
      },
      {
        path: 'settings/permissions',
        element: (
          <AdminRoute>
            <PermissionsPage />
          </AdminRoute>
        ),
      },
      {
        path: 'settings/audit-logs',
        element: (
          <AdminRoute>
            <AuditLogsPage />
          </AdminRoute>
        ),
      },
      {
        path: 'students',
        children: [
          {
            index: true,
            element: (
              <RoleRoute roles={['admin', 'teacher', 'staff', 'hr', 'principal', 'hod', 'super_admin']}>
                <StudentsPage />
              </RoleRoute>
            ),
          },
          {
            path: ':studentId',
            element: (
              <RoleRoute roles={['admin', 'teacher', 'staff', 'hr', 'principal', 'hod', 'super_admin']}>
                <LazyPage>
                  <StudentHubLayout />
                </LazyPage>
              </RoleRoute>
            ),
            children: [
              { index: true, element: <Navigate to="profile" replace /> },
              {
                path: ':tab',
                element: (
                  <LazyPage>
                    <StudentHubTabOutlet />
                  </LazyPage>
                ),
              },
            ],
          },
        ],
      },
      {
        path: 'academic-enrollment',
        element: (
          <RoleRoute roles={['admin', 'teacher', 'principal', 'hod', 'super_admin']}>
            <AcademicEnrollmentPage />
          </RoleRoute>
        ),
      },
      {
        path: 'classes',
        element: (
          <RoleRoute roles={['admin', 'teacher', 'principal', 'hod', 'super_admin']}>
            <ClassesPage />
          </RoleRoute>
        ),
      },
      {
        path: 'staff',
        element: (
          <RoleRoute roles={['admin', 'hr', 'principal', 'hod', 'super_admin']}>
            <StaffPage />
          </RoleRoute>
        ),
      },
      {
        path: 'parents',
        element: (
          <RoleRoute roles={['admin', 'crm', 'staff', 'principal', 'super_admin']}>
            <ParentsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'admissions',
        element: (
          <RoleRoute roles={['admin', 'crm', 'accounts', 'principal', 'super_admin']}>
            <AdmissionsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'admissions/applications',
        element: (
          <RoleRoute roles={['admin', 'crm', 'accounts', 'principal', 'super_admin']}>
            <ApplicationsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'timetable',
        element: (
          <RoleRoute roles={['admin', 'teacher', 'principal', 'hod', 'super_admin', 'student', 'parent']}>
            <TimetablePage />
          </RoleRoute>
        ),
      },
      {
        path: 'calendar',
        element: (
          <RoleRoute roles={['admin', 'teacher', 'staff', 'principal', 'hod', 'super_admin']}>
            <CalendarPage />
          </RoleRoute>
        ),
      },
      {
        path: 'attendance',
        element: (
          <RoleRoute roles={['admin', 'teacher', 'staff', 'principal', 'hod', 'super_admin']}>
            <AttendancePage />
          </RoleRoute>
        ),
      },
      {
        path: 'lms',
        element: (
          <RoleRoute roles={['admin', 'teacher', 'student', 'super_admin']}>
            <LMSPage />
          </RoleRoute>
        ),
      },
      {
        path: 'exams',
        element: (
          <RoleRoute roles={['admin', 'teacher', 'principal', 'hod', 'super_admin']}>
            <ExamsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'results',
        element: (
          <RoleRoute roles={['admin', 'teacher', 'student', 'parent', 'principal', 'hod', 'super_admin']}>
            <ResultsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'homework',
        element: (
          <RoleRoute roles={['admin', 'teacher', 'student', 'parent', 'super_admin']}>
            <HomeworkPage />
          </RoleRoute>
        ),
      },
      {
        path: 'assignments',
        element: (
          <RoleRoute roles={['admin', 'teacher', 'student', 'principal', 'hod', 'super_admin']}>
            <AssignmentsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'help',
        element: (
          <LazyPage>
            <HelpPage />
          </LazyPage>
        ),
      },
      {
        path: 'hrms',
        element: (
          <RoleRoute roles={['admin', 'hr', 'principal', 'hod', 'super_admin']}>
            <HrPipelinePage />
          </RoleRoute>
        ),
      },
      {
        path: 'hrms/performance',
        element: (
          <RoleRoute roles={['admin', 'hr', 'principal', 'hod', 'super_admin']}>
            <PerformanceAnalyticsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'hrms/offer-letter',
        element: (
          <RoleRoute roles={['admin', 'hr', 'super_admin']}>
            <OfferLetterTemplatePage />
          </RoleRoute>
        ),
      },
      {
        path: 'hrms/operations',
        element: (
          <RoleRoute roles={['admin', 'hr', 'super_admin']}>
            <HRMSPage />
          </RoleRoute>
        ),
      },
      {
        path: 'hrms/careers-form',
        element: (
          <RoleRoute roles={['admin', 'hr', 'super_admin']}>
            <CareersFormConfigPage />
          </RoleRoute>
        ),
      },
      {
        path: 'hrms/staff-attendance',
        element: (
          <RoleRoute roles={['admin', 'hr', 'principal', 'super_admin']}>
            <StaffAttendancePage />
          </RoleRoute>
        ),
      },
      {
        path: 'my-leave',
        element: (
          <RoleRoute roles={['admin', 'hr', 'teacher', 'staff', 'principal', 'hod', 'super_admin']}>
            <MyLeavePage />
          </RoleRoute>
        ),
      },
      {
        path: 'payroll',
        element: (
          <RoleRoute roles={['admin', 'hr', 'accounts', 'super_admin']}>
            <PayrollPage />
          </RoleRoute>
        ),
      },
      {
        path: 'inventory',
        element: (
          <RoleRoute roles={['admin', 'inventory', 'staff', 'super_admin']}>
            <InventoryPage />
          </RoleRoute>
        ),
      },
      {
        path: 'accounts',
        element: (
          <RoleRoute roles={['admin', 'accounts', 'super_admin']}>
            <AccountsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'fees',
        element: (
          <RoleRoute roles={['admin', 'accounts', 'super_admin']}>
            <FeesPage />
          </RoleRoute>
        ),
      },
      {
        path: 'reports',
        element: (
          <RoleRoute roles={['admin', 'principal', 'super_admin']}>
            <ReportsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'analytics',
        element: (
          <RoleRoute roles={['admin', 'principal', 'super_admin']}>
            <AnalyticsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'notifications',
        element: (
          <LazyPage>
            <NotificationsPage />
          </LazyPage>
        ),
      },
      {
        path: 'my-profile',
        element: (
          <RoleRoute roles={['student']}>
            <LazyPage>
              <MyStudentHubLayout />
            </LazyPage>
          </RoleRoute>
        ),
        children: [
          { index: true, element: <Navigate to="profile" replace /> },
          {
            path: ':tab',
            element: (
              <LazyPage>
                <StudentHubTabOutlet />
              </LazyPage>
            ),
          },
        ],
      },
      {
        path: 'profile',
        element: (
          <LazyPage>
            <ProfilePage />
          </LazyPage>
        ),
      },
      {
        path: '*',
        element: (
          <LazyPage>
            <NotFoundPage />
          </LazyPage>
        ),
      },
    ],
  },
  {
    path: '*',
    element: (
      <LazyPage>
        <NotFoundPage />
      </LazyPage>
    ),
  },
])
