import { describe, expect, it, vi, beforeEach } from 'vitest'
import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import authReducer, { loginSuccess } from '@/features/auth/store/authSlice'
import type { AuthResponse } from '@/types/auth'
import { PublicRoute } from '@/routes/ProtectedRoute'
import LoginPage from '@/pages/auth/LoginPage'
import SchoolPortalLoginPage from '@/pages/auth/SchoolPortalLoginPage'

const mockLogin = vi.fn()
const mockLoginStudent = vi.fn()
const mockRequestStudentOtp = vi.fn()
const mockLoginWithStudentOtp = vi.fn()
const mockVerifySchoolAccess = vi.fn()
const mockGetSchoolPortal = vi.fn()

vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    login: mockLogin,
    loginStudent: mockLoginStudent,
    requestStudentOtp: mockRequestStudentOtp,
    loginWithStudentOtp: mockLoginWithStudentOtp,
    isLoading: false,
  }),
}))

vi.mock('@/services/authService', () => ({
  authService: {
    forgotPassword: vi.fn(),
    verifySchoolAccess: (...args: unknown[]) => mockVerifySchoolAccess(...args),
    getSchoolPortal: (...args: unknown[]) => mockGetSchoolPortal(...args),
  },
}))

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

function renderPublicRoute(authPayload?: AuthResponse) {
  const store = configureStore({
    reducer: combineReducers({ auth: authReducer }),
  })
  if (authPayload) {
    store.dispatch(loginSuccess(authPayload))
  }

  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicRoute>
                <div>Login Screen</div>
              </PublicRoute>
            }
          />
          <Route path="/first-login-password" element={<div>Change Temporary Password</div>} />
          <Route path="/setup" element={<div>Academic Setup Wizard</div>} />
          <Route path="/dashboard" element={<div>School Dashboard</div>} />
          <Route path="/my-profile" element={<div>Student Profile Hub</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}

describe('Multi-tenant routing & Common LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockLogin.mockReset()
    mockLoginStudent.mockReset()
    mockVerifySchoolAccess.mockReset()
    mockGetSchoolPortal.mockReset()
    window.sessionStorage.clear()
    window.localStorage.clear()
  })

  it('redirects School Admin with temporary password (mustChangePassword: true) to /first-login-password', () => {
    renderPublicRoute({
      token: 'tok-0',
      user: {
        id: 'u-1',
        email: 'admin@gf.edu',
        firstName: 'Priya',
        lastName: 'Admin',
        role: 'admin',
        roleId: 'role-admin',
        tenantId: 'ten-1',
        schoolId: 'sch-1',
        mustChangePassword: true,
        isSetupCompleted: false,
        permissions: ['*.*'],
        isActive: true,
        createdAt: '2026-12-26T00:00:00.000Z',
      },
    })

    expect(screen.getByText('Change Temporary Password')).toBeInTheDocument()
  })

  it('redirects newly onboarded School Admin (isSetupCompleted: false) to /setup after password update', () => {
    renderPublicRoute({
      token: 'tok-1',
      user: {
        id: 'u-1',
        email: 'admin@gf.edu',
        firstName: 'Priya',
        lastName: 'Admin',
        role: 'admin',
        roleId: 'role-admin',
        tenantId: 'ten-1',
        schoolId: 'sch-1',
        mustChangePassword: false,
        isSetupCompleted: false,
        permissions: ['*.*'],
        isActive: true,
        createdAt: '2026-12-26T00:00:00.000Z',
      },
    })

    expect(screen.getByText('Academic Setup Wizard')).toBeInTheDocument()
  })

  it('redirects returning School Admin (isSetupCompleted: true) directly to /dashboard', () => {
    renderPublicRoute({
      token: 'tok-2',
      user: {
        id: 'u-1',
        email: 'admin@gf.edu',
        firstName: 'Priya',
        lastName: 'Admin',
        role: 'admin',
        roleId: 'role-admin',
        tenantId: 'ten-1',
        schoolId: 'sch-1',
        mustChangePassword: false,
        isSetupCompleted: true,
        permissions: ['*.*'],
        isActive: true,
        createdAt: '2026-12-26T00:00:00.000Z',
      },
    })

    expect(screen.getByText('School Dashboard')).toBeInTheDocument()
  })

  it('submits common Staff Login with only Email and Password (no School Code required)', async () => {
    mockLogin.mockResolvedValueOnce({})

    render(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>,
    )

    expect(screen.queryByLabelText('School Code')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@gf.edu' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'TempPass@123' } })
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }))

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({
        email: 'admin@gf.edu',
        password: 'TempPass@123',
      })
    })
  })

  it('opens empty School Login form (Step 1) when clicking School Login beside Student and redirects to school-specific portal instead of dashboard', async () => {
    mockVerifySchoolAccess.mockResolvedValueOnce({
      portalToken: 'portal-jwt-1',
      school: {
        id: 'sch-ajay',
        tenantId: 'ten-ajay',
        name: 'Ajay English School',
        slug: 'ajay-english-school',
        code: 'AES001',
        logoUrl: '/api/uploads/branding/sch-ajay/logo.png',
        city: 'Pune',
        state: 'Maharashtra',
        country: 'India',
        status: 'active',
      },
    })
    mockGetSchoolPortal.mockResolvedValueOnce({
      verifiedViaAccessStep: true,
      school: {
        id: 'sch-ajay',
        tenantId: 'ten-ajay',
        name: 'Ajay English School',
        slug: 'ajay-english-school',
        code: 'AES001',
        logoUrl: '/api/uploads/branding/sch-ajay/logo.png',
        city: 'Pune',
        state: 'Maharashtra',
        country: 'India',
        status: 'active',
      },
    })

    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/school/:schoolSlug/login" element={<SchoolPortalLoginPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('School Login')).toBeInTheDocument()
    expect(screen.getByText('Access your school')).toBeInTheDocument()

    const schoolLoginBtn = screen.getByRole('button', { name: /Open School Login form/i })
    fireEvent.click(schoolLoginBtn)

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    const emailInput = screen.getByLabelText('School Email Address') as HTMLInputElement
    const modalPwInput = document.getElementById('module-admin-password') as HTMLInputElement
    expect(emailInput.value).toBe('')
    expect(modalPwInput.value).toBe('')
    expect(screen.queryByText(/Vetriea Eduverse Modules/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('School Code')).not.toBeInTheDocument()

    fireEvent.change(emailInput, { target: { value: 'admin@ajay.edu' } })
    fireEvent.change(modalPwInput, { target: { value: 'AjayTemp@2026!' } })
    const modal = screen.getByRole('dialog')
    const submitBtn = modal.querySelector('button[type="submit"]') as HTMLButtonElement
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(mockVerifySchoolAccess).toHaveBeenCalledWith({
        email: 'admin@ajay.edu',
        password: 'AjayTemp@2026!',
      })
    })
    expect(mockLogin).not.toHaveBeenCalled()

    await waitFor(
      () => {
        expect(screen.getByText(/Sign in to your Ajay English School account/i)).toBeInTheDocument()
      },
      { timeout: 4000 },
    )

    // Step 2 & 3 assertions: school branding replaces Vetriea, Quick Access replaces Quick Demo Access, no Super Admin/DEMO/demo emails
    expect(screen.getByText('Quick Access')).toBeInTheDocument()
    expect(screen.queryByText('Quick Demo Access')).not.toBeInTheDocument()
    expect(screen.queryByText(/^DEMO$/)).not.toBeInTheDocument()
    expect(screen.queryByText('Super Admin')).not.toBeInTheDocument()
    expect(screen.queryByText('admin@mbw.in')).not.toBeInTheDocument()
    expect(screen.getByText('Exit School')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Select Principal login/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Select Teacher login/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Select Student login/i })).toBeInTheDocument()

    // No role badge pre-selected until user clicks a Quick Access role card
    expect(screen.queryByText(/^Role:/)).not.toBeInTheDocument()

    // Selecting Principal sets role selection without auto-filling credentials
    fireEvent.click(screen.getByRole('button', { name: /Select Principal login/i }))
    expect(screen.getByText(/^Role:/)).toHaveTextContent('Role: Principal')
    expect((document.getElementById('school-staff-email') as HTMLInputElement).value).toBe('')
    expect((document.getElementById('school-staff-password') as HTMLInputElement).value).toBe('')

    fireEvent.click(screen.getByRole('button', { name: /Clear/i }))
    expect(screen.queryByText(/^Role:/)).not.toBeInTheDocument()

    fireEvent.change(document.getElementById('school-staff-email') as HTMLInputElement, {
      target: { value: 'admin@ajay.edu' },
    })
    fireEvent.change(document.getElementById('school-staff-password') as HTMLInputElement, {
      target: { value: 'AjayTemp@2026!' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({
        email: 'admin@ajay.edu',
        password: 'AjayTemp@2026!',
        schoolId: 'sch-ajay',
        schoolSlug: 'ajay-english-school',
      })
    })
  })

  it('displays school-specific Quick Demo Access cards in Demo Mode, auto-fills credentials on click without auto-login, and switches tabs cleanly', async () => {
    const anilDemoAccounts = [
      { role: 'admin', label: 'Admin', subtitle: 'School Administrator', email: 'admin@anil-school.demo', password: 'SandboxAdmin@AS001!', mode: 'staff' },
      { role: 'principal', label: 'Principal', subtitle: 'Head of School', email: 'principal@anil-school.demo', password: 'SandboxPrincipal@AS001!', mode: 'staff' },
      { role: 'hr', label: 'HR', subtitle: 'Human Resources', email: 'hr@anil-school.demo', password: 'SandboxHr@AS001!', mode: 'staff' },
      { role: 'hod', label: 'HOD', subtitle: 'Department Head', email: 'hod@anil-school.demo', password: 'SandboxHod@AS001!', mode: 'staff' },
      { role: 'crm', label: 'CRE', subtitle: 'Admissions & Relations', email: 'cre@anil-school.demo', password: 'SandboxCre@AS001!', mode: 'staff' },
      { role: 'accounts', label: 'Accounts', subtitle: 'Fee & Finance Team', email: 'accounts@anil-school.demo', password: 'SandboxAccounts@AS001!', mode: 'staff' },
      { role: 'staff', label: 'Staff', subtitle: 'Campus Operations', email: 'staff@anil-school.demo', password: 'SandboxStaff@AS001!', mode: 'staff' },
      { role: 'teacher', label: 'Teacher', subtitle: 'Faculty & Academics', email: 'teacher@anil-school.demo', password: 'SandboxTeacher@AS001!', mode: 'staff' },
      { role: 'parent', label: 'Parent', subtitle: 'Guardian Portal', email: 'parent@anil-school.demo', password: 'SandboxParent@AS001!', mode: 'staff' },
      { role: 'student', label: 'Student', subtitle: 'Student Portal', email: 'student@anil-school.demo', password: 'SandboxStudent@AS001!', mode: 'student' },
    ]
    mockGetSchoolPortal.mockResolvedValueOnce({
      verifiedViaAccessStep: true,
      demoModeEnabled: true,
      demoAccounts: anilDemoAccounts,
      school: {
        id: 'sch-anil',
        tenantId: 'ten-anil',
        name: 'Anil School',
        slug: 'anil-school',
        code: 'AS001',
        city: 'Pune',
        state: 'Maharashtra',
        country: 'India',
        status: 'active',
      },
    })
    mockLogin.mockResolvedValueOnce({})
    mockLoginStudent.mockResolvedValueOnce({})

    render(
      <MemoryRouter initialEntries={['/school/anil-school/login']}>
        <Routes>
          <Route path="/school/:schoolSlug/login" element={<SchoolPortalLoginPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(
      () => {
        expect(screen.getByText('Quick Demo Access')).toBeInTheDocument()
      },
      { timeout: 4000 },
    )

    // DEMO badge replaces visible school code badge in Demo Mode
    expect(screen.getByText(/^DEMO$/)).toBeInTheDocument()
    expect(screen.queryByText('AS001')).not.toBeInTheDocument()
    expect(screen.getByText('admin@anil-school.demo')).toBeInTheDocument()
    expect(screen.getByText('student@anil-school.demo')).toBeInTheDocument()
    expect(screen.queryByText('admin@mbw.in')).not.toBeInTheDocument()

    // Click Teacher card -> autofills Teacher demo email & password, stays on Staff tab, does NOT auto-submit
    fireEvent.click(screen.getByRole('button', { name: /Use Teacher demo account/i }))
    await waitFor(() => {
      expect((document.getElementById('school-staff-email') as HTMLInputElement).value).toBe(
        'teacher@anil-school.demo',
      )
      expect((document.getElementById('school-staff-password') as HTMLInputElement).value).toBe(
        'SandboxTeacher@AS001!',
      )
    })
    expect(mockLogin).not.toHaveBeenCalled()
    expect(
      screen.getByRole('button', { name: /Use Teacher demo account/i }),
    ).toHaveAttribute('aria-pressed', 'true')

    // Click Sign In -> authenticates filled demo teacher credentials
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))
    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({
        email: 'teacher@anil-school.demo',
        password: 'SandboxTeacher@AS001!',
        schoolId: 'sch-anil',
        schoolSlug: 'anil-school',
        expectedRole: 'teacher',
      })
    })

    // Click Student card -> automatically switches to Student tab & autofills Student demo email & password
    fireEvent.click(screen.getByRole('button', { name: /Use Student demo account/i }))
    await waitFor(() => {
      expect((document.getElementById('school-student-identifier') as HTMLInputElement).value).toBe(
        'student@anil-school.demo',
      )
      expect((document.getElementById('school-student-password') as HTMLInputElement).value).toBe(
        'SandboxStudent@AS001!',
      )
    })
    expect(mockLoginStudent).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))
    await waitFor(() => {
      expect(mockLoginStudent).toHaveBeenCalledWith({
        identifier: 'student@anil-school.demo',
        password: 'SandboxStudent@AS001!',
        schoolId: 'sch-anil',
        schoolSlug: 'anil-school',
        expectedRole: 'student',
      })
    })
  })
})
