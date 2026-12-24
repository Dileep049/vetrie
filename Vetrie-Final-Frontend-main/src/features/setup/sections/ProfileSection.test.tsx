import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProfileSection } from './ProfileSection'
import { SectionHost } from '../components/SectionController'
import { setupService, resourceService } from '../services/setupService'
import { ApiError } from '@/lib/http'

vi.mock('../services/setupService', () => ({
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
  },
}))

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

function renderProfile() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={qc}>
      <SectionHost>
        {(controller) => (
          <div>
            <ProfileSection />
            {controller && (
              <div>
                <button type="button" disabled={!controller.dirty} onClick={() => controller.discard?.()}>
                  Discard
                </button>
                <button
                  type="button"
                  disabled={!controller.dirty || controller.saving}
                  onClick={() => void controller.save()}
                >
                  Save changes
                </button>
              </div>
            )}
          </div>
        )}
      </SectionHost>
    </QueryClientProvider>,
  )
}

describe('ProfileSection', () => {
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
      steps: [],
      stepOverrides: [],
      currentStepId: 'profile',
      checks: {},
    })
    vi.mocked(resourceService.list).mockResolvedValue([])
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
  })

  it('shows meaningful error with Retry button instead of infinite spinner when profile fails', async () => {
    vi.mocked(setupService.getProfile)
      .mockRejectedValueOnce(new ApiError('School not found', { statusCode: 404 }))
      .mockResolvedValueOnce({
        id: 'school-001',
        name: 'MBW International School',
        code: 'MBW-IS-001',
        board: 'CBSE',
        principalId: '',
        vicePrincipalId: '',
        lowerHead: { staffId: '', title: '' },
        upperCoordinatorId: '',
      })

    renderProfile()

    expect(await screen.findByText('Could not load school profile')).toBeInTheDocument()
    expect(screen.getByText('School not found')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /retry/i }))

    await waitFor(() => {
      expect(screen.getByDisplayValue('MBW International School')).toBeInTheDocument()
    })
  })

  it('renders form even when optional staff and catalog requests reject', async () => {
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
    vi.mocked(setupService.listStaff).mockRejectedValue(new ApiError('Staff fetch failed', { statusCode: 500 }))
    vi.mocked(setupService.getCatalog).mockRejectedValue(new ApiError('Catalog fetch failed', { statusCode: 500 }))

    renderProfile()

    expect(await screen.findByDisplayValue('MBW International School')).toBeInTheDocument()
  })

  it('supports editing, discarding local draft changes, and saving changes', async () => {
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
    vi.mocked(setupService.updateProfile).mockResolvedValue({
      id: 'school-001',
      name: 'MBW Updated',
      code: 'MBW-IS-001',
      board: 'CBSE',
      principalId: '',
      vicePrincipalId: '',
      lowerHead: { staffId: '', title: '' },
      upperCoordinatorId: '',
    })

    renderProfile()

    const input = await screen.findByDisplayValue('MBW International School')
    fireEvent.change(input, { target: { value: 'Temporary Unsaved Name' } })
    expect(screen.getByDisplayValue('Temporary Unsaved Name')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /discard/i }))
    await waitFor(() => {
      expect(screen.getByDisplayValue('MBW International School')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByDisplayValue('MBW International School'), {
      target: { value: 'MBW Updated' },
    })
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() => {
      expect(setupService.updateProfile).toHaveBeenCalledWith({
        name: 'MBW Updated',
        principalId: '',
        vicePrincipalId: '',
      })
    })
  })
})
