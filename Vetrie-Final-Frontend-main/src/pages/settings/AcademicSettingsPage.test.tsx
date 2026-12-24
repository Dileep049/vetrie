import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import AcademicSettingsPage from './AcademicSettingsPage'
import { setupService, resourceService } from '@/features/setup/services/setupService'

vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 'user-admin',
      email: 'admin@mbw.in',
      role: 'admin',
      tenantId: 'tenant-001',
      schoolId: 'school-001',
    },
  }),
}))

vi.mock('@/features/setup/services/setupService', () => ({
  RESOURCE_PATHS: {
    years: '/academics/years',
    bellSchedules: '/academics/bell-schedules',
    divisions: '/school/divisions',
    grades: '/school/classes',
    blocks: '/school/blocks',
    rooms: '/school/rooms',
    departments: '/school/departments',
    subjects: '/academics/subjects',
    customFields: '/school/custom-fields',
    staffDuties: '/academics/staff-duties',
  },
  resourceService: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
  setupService: {
    getState: vi.fn(),
    getCatalog: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    listStaff: vi.fn(),
    listWorkload: vi.fn(),
    syncWorkload: vi.fn(),
    setOverrides: vi.fn(),
  },
}))

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

function renderSettings(initialPath = '/settings/academic/profile') {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/settings/academic/:section?" element={<AcademicSettingsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AcademicSettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.mocked(setupService.getState).mockResolvedValue({
      schoolId: 'school-001',
      tenantId: 'tenant-001',
      schoolName: 'MBW International School',
      status: 'in_progress',
      templateId: null,
      templateName: 'Standard setup',
      catalogPreset: 'default',
      steps: [
        { id: 'profile', enabled: true, required: true, locked: false, order: 0, state: 'pending' },
        { id: 'year', enabled: true, required: true, locked: false, order: 1, state: 'pending' },
        { id: 'structure', enabled: true, required: true, locked: false, order: 2, state: 'pending' },
        { id: 'campus', enabled: true, required: false, locked: false, order: 3, state: 'pending' },
        { id: 'curriculum', enabled: true, required: true, locked: false, order: 4, state: 'pending' },
        { id: 'workload', enabled: true, required: false, locked: false, order: 5, state: 'pending' },
        { id: 'timetable', enabled: true, required: true, locked: false, order: 6, state: 'pending' },
        { id: 'review', enabled: true, required: true, locked: false, order: 7, state: 'pending' },
      ],
      stepOverrides: [],
      currentStepId: 'profile',
      checks: {},
    })
    vi.mocked(setupService.getProfile).mockResolvedValue({
      id: 'school-001',
      name: 'MBW International School',
      code: 'MBW-IS-001',
      board: 'CBSE',
      principalId: '',
      vicePrincipalId: '',
      lowerHead: { staffId: '', title: '' },
      upperCoordinatorId: '',
    })
    vi.mocked(setupService.getCatalog).mockResolvedValue({
      id: 'cat-1',
      preset: 'default',
      syllabuses: [],
      previousBoards: [],
      divisionKinds: [],
      departmentPresets: [],
      designations: [],
      headTitles: [],
      roomKinds: [],
      specialRoomPresets: [],
      blockNamePresets: [],
      subjectTemplates: [],
      paperTemplates: [],
    })
    vi.mocked(setupService.listStaff).mockResolvedValue([])
    vi.mocked(setupService.listWorkload).mockResolvedValue([])
    vi.mocked(setupService.syncWorkload).mockResolvedValue([])
    vi.mocked(resourceService.list).mockImplementation(async (resource) => {
      if (resource === 'years') {
        return [
          {
            id: 'ay-1',
            label: '2026-2027',
            status: 'draft',
            isCurrent: true,
            terms: [{ id: 't-1', name: 'Term 1', start: '2026-06-01', end: '2026-09-30' }],
            holidays: [],
            weekends: [false, false, false, false, false, true, true],
          },
        ]
      }
      return []
    })
  })

  it('always displays Discard Changes and Save Changes on School Profile and warns on tab switch when dirty', async () => {
    renderSettings('/settings/academic/profile')

    const input = await screen.findByDisplayValue('MBW International School')
    const discardBtn = screen.getByRole('button', { name: /discard changes/i })
    const saveBtn = screen.getByRole('button', { name: /save changes/i })

    expect(discardBtn).toBeVisible()
    expect(saveBtn).toBeVisible()
    expect(discardBtn).toBeDisabled()
    expect(saveBtn).toBeDisabled()

    fireEvent.change(input, { target: { value: 'MBW Edited' } })
    expect(discardBtn).toBeEnabled()
    expect(saveBtn).toBeEnabled()

    // Try switching tab while unsaved
    fireEvent.click(screen.getByRole('link', { name: 'Academic year' }))
    expect(await screen.findByText('Unsaved changes', { selector: 'h2' })).toBeInTheDocument()

    // Stay on current tab
    fireEvent.click(screen.getByRole('button', { name: /stay here/i }))
    expect(screen.getByDisplayValue('MBW Edited')).toBeInTheDocument()

    // Discard Changes restores original value
    fireEvent.click(discardBtn)
    await waitFor(() => {
      expect(screen.getByDisplayValue('MBW International School')).toBeInTheDocument()
    })
  })

  it.each([
    ['profile', 'School profile'],
    ['year', 'Academic year'],
    ['structure', 'Structure'],
    ['campus', 'Campus'],
    ['curriculum', 'Curriculum'],
    ['workload', 'Staff workload'],
    ['bell-schedule', 'Bell schedule'],
    ['steps', 'Setup steps'],
  ])('renders Discard Changes and Save Changes action bar on %s tab', async (slug) => {
    renderSettings(`/settings/academic/${slug}`)

    expect(await screen.findByRole('button', { name: /discard changes/i })).toBeVisible()
    expect(screen.getByRole('button', { name: /save changes/i })).toBeVisible()
  })
})
