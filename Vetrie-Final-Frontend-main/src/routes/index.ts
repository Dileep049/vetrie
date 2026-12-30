import { createElement, type ComponentType } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import * as R from './routeComponents'

const SCHOOL_SETUP_ROLES = ['admin', 'principal', 'super_admin']

const lazy = (Comp: ComponentType) => createElement(R.LazyPage, null, createElement(Comp))
const superAdmin = (Comp: ComponentType) => createElement(R.SuperAdminRoute, null, createElement(Comp))
const admin = (Comp: ComponentType) => createElement(R.AdminRoute, null, createElement(Comp))
const role = (roles: string[], Comp: ComponentType) =>
  createElement(R.RoleRoute, { roles }, createElement(Comp))

export const router = createBrowserRouter([
  {
    path: '/login',
    element: createElement(
      R.PublicRoute,
      null,
      createElement(R.AuthLayout, null, lazy(R.LoginPage)),
    ),
  },
  {
    path: '/school/:schoolSlug/login',
    element: lazy(R.SchoolPortalLoginPage),
  },
  {
    path: '/set-password',
    element: createElement(
      R.AuthLayout,
      null,
      lazy(R.SetPasswordPage),
    ),
  },
  {
    path: '/reset-password',
    element: createElement(
      R.AuthLayout,
      null,
      lazy(R.SetPasswordPage),
    ),
  },
  {
    path: '/first-login-password',
    element: createElement(
      R.ProtectedRoute,
      null,
      createElement(R.AuthLayout, null, lazy(R.FirstLoginChangePasswordPage)),
    ),
  },
  { path: '/embed/enquiry', element: lazy(R.EmbedEnquiryPage) },
  { path: '/embed/application', element: lazy(R.EmbedApplicationPage) },
  { path: '/embed/careers', element: lazy(R.EmbedCareersPage) },
  { path: '/offer-response', element: lazy(R.OfferResponsePage) },
  {
    path: '/',
    element: createElement(R.ProtectedRoute, null, createElement(R.AppLayout)),
    children: [
      { index: true, element: createElement(Navigate, { to: '/dashboard', replace: true }) },
      { path: 'dashboard', element: lazy(R.DashboardPage) },
      { path: 'super-admin', element: superAdmin(R.SuperAdminOverviewPage) },
      { path: 'super-admin/tenants', element: superAdmin(R.TenantsPage) },
      { path: 'super-admin/schools', element: superAdmin(R.SchoolsPage) },
      { path: 'super-admin/plans', element: superAdmin(R.PlansPage) },
      { path: 'super-admin/subscriptions', element: superAdmin(R.SubscriptionsPage) },
      { path: 'super-admin/system-registry', element: superAdmin(R.SystemRegistryPage) },
      { path: 'super-admin/setup-templates', element: superAdmin(R.SetupTemplatesPage) },
      { path: 'setup', element: role(SCHOOL_SETUP_ROLES, R.SetupWizardPage) },
      { path: 'settings/academic/:section?', element: role([...SCHOOL_SETUP_ROLES, 'hod'], R.AcademicSettingsPage) },
      { path: 'settings/catalog', element: role(SCHOOL_SETUP_ROLES, R.CatalogSettingsPage) },
      { path: 'settings/custom-fields', element: role(SCHOOL_SETUP_ROLES, R.CustomFieldsSettingsPage) },
      { path: 'settings/branding', element: role(SCHOOL_SETUP_ROLES, R.BrandingSettingsPage) },
      { path: 'settings/themes', element: lazy(R.ThemesPage) },
      { path: 'settings/email', element: admin(R.EmailSmtpPage) },
      { path: 'settings/notifications', element: role(['admin', 'principal', 'super_admin'], R.NotificationSettingsPage) },
      { path: 'settings/mobile-nav', element: lazy(R.MobileNavSettingsPage) },
      { path: 'settings/users', element: admin(R.UsersPage) },
      { path: 'settings/roles', element: admin(R.RolesPage) },
      { path: 'settings/permissions', element: admin(R.PermissionsPage) },
      { path: 'settings/student-data-access', element: role(['admin', 'principal', 'super_admin'], R.StudentDataAccessPage) },
      { path: 'settings/audit-logs', element: admin(R.AuditLogsPage) },
      {
        path: 'students',
        children: [
          {
            index: true,
            element: role(['admin', 'teacher', 'staff', 'hr', 'principal', 'hod', 'super_admin'], R.StudentsPage),
          },
          {
            path: ':studentId',
            element: role(['admin', 'teacher', 'staff', 'hr', 'principal', 'hod', 'super_admin'], R.StudentHubLayout),
            children: [
              { index: true, element: createElement(Navigate, { to: 'profile', replace: true }) },
              { path: ':tab', element: lazy(R.StudentHubTabOutlet) },
            ],
          },
        ],
      },
      { path: 'academic-enrollment', element: role(['admin', 'teacher', 'principal', 'hod', 'super_admin'], R.AcademicEnrollmentPage) },
      { path: 'classes', element: role(['admin', 'teacher', 'principal', 'hod', 'super_admin'], R.ClassesPage) },
      { path: 'staff', element: role(['admin', 'hr', 'principal', 'hod', 'super_admin'], R.StaffPage) },
      { path: 'parents', element: role(['admin', 'crm', 'staff', 'principal', 'super_admin'], R.ParentsPage) },
      { path: 'admissions', element: role(['admin', 'crm', 'accounts', 'principal', 'super_admin'], R.AdmissionsPage) },
      { path: 'admissions/applications', element: role(['admin', 'crm', 'accounts', 'principal', 'super_admin'], R.ApplicationsPage) },
      { path: 'timetable', element: role(['admin', 'teacher', 'principal', 'hod', 'super_admin', 'student', 'parent'], R.TimetablePage) },
      { path: 'calendar', element: role(['admin', 'teacher', 'staff', 'principal', 'hod', 'super_admin'], R.CalendarPage) },
      { path: 'attendance', element: role(['admin', 'teacher', 'staff', 'principal', 'hod', 'super_admin'], R.AttendancePage) },
      { path: 'lms', element: role(['admin', 'teacher', 'student', 'super_admin'], R.LMSPage) },
      { path: 'exams', element: role(['admin', 'teacher', 'principal', 'hod', 'super_admin'], R.ExamsPage) },
      { path: 'results', element: role(['admin', 'teacher', 'student', 'parent', 'principal', 'hod', 'super_admin'], R.ResultsPage) },
      { path: 'homework', element: role(['admin', 'teacher', 'student', 'parent', 'super_admin'], R.HomeworkPage) },
      { path: 'assignments', element: role(['admin', 'teacher', 'student', 'principal', 'hod', 'super_admin'], R.AssignmentsPage) },
      { path: 'help', element: lazy(R.HelpPage) },
      { path: 'hrms', element: role(['admin', 'hr', 'principal', 'hod', 'super_admin'], R.HrPipelinePage) },
      { path: 'hrms/performance', element: role(['admin', 'hr', 'principal', 'hod', 'super_admin'], R.PerformanceAnalyticsPage) },
      { path: 'hrms/offer-letter', element: role(['admin', 'hr', 'super_admin'], R.OfferLetterTemplatePage) },
      { path: 'hrms/operations', element: role(['admin', 'hr', 'super_admin'], R.HRMSPage) },
      { path: 'hrms/careers-form', element: role(['admin', 'hr', 'super_admin'], R.CareersFormConfigPage) },
      { path: 'hrms/staff-attendance', element: role(['admin', 'hr', 'principal', 'super_admin'], R.StaffAttendancePage) },
      { path: 'my-leave', element: role(['admin', 'hr', 'teacher', 'staff', 'principal', 'hod', 'super_admin'], R.MyLeavePage) },
      { path: 'payroll', element: role(['admin', 'hr', 'accounts', 'super_admin'], R.PayrollPage) },
      { path: 'inventory', element: role(['admin', 'inventory', 'staff', 'super_admin'], R.InventoryPage) },
      { path: 'accounts', element: role(['admin', 'accounts', 'super_admin'], R.AccountsPage) },
      { path: 'fees', element: role(['admin', 'accounts', 'super_admin'], R.FeesPage) },
      { path: 'reports', element: role(['admin', 'principal', 'super_admin'], R.ReportsPage) },
      { path: 'analytics', element: role(['admin', 'principal', 'super_admin'], R.AnalyticsPage) },
      { path: 'notifications', element: lazy(R.NotificationsPage) },
      {
        path: 'my-profile',
        element: role(['student'], R.MyStudentHubLayout),
        children: [
          { index: true, element: createElement(Navigate, { to: 'profile', replace: true }) },
          { path: ':tab', element: lazy(R.StudentHubTabOutlet) },
        ],
      },
      { path: 'profile', element: lazy(R.ProfilePage) },
      { path: '*', element: lazy(R.NotFoundPage) },
    ],
  },
  { path: '*', element: lazy(R.NotFoundPage) },
])
