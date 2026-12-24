import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import {
  ADMISSION_PIPELINE,
  STAGE_ACTION_LABELS,
  getStageActions,
  normalizeAdmissionStatus,
} from '../types/admission'
import { schoolService } from '../services/schoolService'
import { MonthCalendar } from '@/features/academics/components/MonthCalendar'
import { StageActionDialog } from '../components/StageActionDialog'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'

vi.mock('@/features/access-control/hooks/usePermissions', () => ({
  usePermissions: vi.fn(() => ({
    can: () => true,
    canEditFees: false,
    canViewSensitiveStudentData: true,
    role: 'cre',
  })),
}))

describe('Admissions pipeline, StageActionDialog & Calendar regressions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('transitions cleanly through verification and test_scheduled stage actions', () => {
    expect(ADMISSION_PIPELINE).toContain('verification')
    expect(ADMISSION_PIPELINE).toContain('test_scheduled')
    expect(ADMISSION_PIPELINE).toContain('test_completed')

    expect(getStageActions('application_submitted')).toContain('verify_data')
    expect(getStageActions('verification')).toContain('schedule_test')
    expect(getStageActions('test_scheduled')).toEqual([
      'reschedule_test',
      'cancel_test',
      'record_test_scores',
    ])
    expect(STAGE_ACTION_LABELS.schedule_test).toBe('Schedule Admission Test')
    expect(STAGE_ACTION_LABELS.reschedule_test).toBe('Reschedule Test')
    expect(STAGE_ACTION_LABELS.cancel_test).toBe('Cancel Test')
    expect(normalizeAdmissionStatus('under_review')).toBe('verification')
  })

  it('exposes all required admissions, enrollment & protected attachment service methods', () => {
    expect(typeof schoolService.getApplicationPreview).toBe('function')
    expect(typeof schoolService.saveApplicationPreview).toBe('function')
    expect(typeof schoolService.getApplicationDocuments).toBe('function')
    expect(typeof schoolService.reviewApplicationDocument).toBe('function')
    expect(typeof schoolService.confirmDocumentVerification).toBe('function')
    expect(typeof schoolService.getTestPrerequisites).toBe('function')
    expect(typeof schoolService.scheduleAdmissionTest).toBe('function')
    expect(typeof schoolService.rescheduleAdmissionTest).toBe('function')
    expect(typeof schoolService.cancelAdmissionTest).toBe('function')
    expect(typeof schoolService.publishTestResults).toBe('function')
    expect(typeof schoolService.bulkPromoteStudents).toBe('function')
    expect(typeof schoolService.fetchHealthAttachmentBlob).toBe('function')
  })

  it('renders MonthCalendar multi-day range without shifting dates across timezones', () => {
    const { container } = render(
      <MonthCalendar
        year={2026}
        month={11}
        selectedDate="2026-12-23"
        onSelectDate={vi.fn()}
        onPrevMonth={vi.fn()}
        onNextMonth={vi.fn()}
        events={[
          {
            id: 'evt-1',
            tenantId: 't1',
            schoolId: 's1',
            title: 'Winter Break',
            type: 'holiday',
            startDate: '2026-12-24',
            endDate: '2026-12-26',
            allDay: true,
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
          },
        ]}
      />,
    )

    const dots = container.querySelectorAll('span.rounded-full')
    expect(dots.length).toBe(3)
  })

  it('enforces Accounts-only fee editing guard for CRE users in StageActionDialog', () => {
    vi.mocked(usePermissions).mockReturnValue({
      can: () => true,
      canEditFees: false,
      canViewSensitiveStudentData: false,
      role: 'cre',
    } as unknown as ReturnType<typeof usePermissions>)

    render(
      <StageActionDialog
        open
        onOpenChange={vi.fn()}
        action="record_registration_fee"
        admission={{
          id: 'adm-1',
          enquiryId: 'ENQ-TEST-1',
          tenantId: 't1',
          schoolId: 's1',
          applicantFirstName: 'Aarav',
          applicantLastName: 'Patel',
          dateOfBirth: '2018-05-12',
          gender: 'male',
          source: 'website',
          applyingForClass: 'Grade 3',
          parentName: 'Rohan Patel',
          parentPhone: '9876543210',
          parentEmail: 'rohan@example.com',
          status: 'counselling',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        }}
        onConfirm={vi.fn()}
      />,
    )

    expect(screen.getByText(/Fee details are managed by the Accounts Team/i)).toBeInTheDocument()
    const submitBtn = screen.getByRole('button', { name: /Save & Continue/i })
    expect(submitBtn).toBeDisabled()
  })
})
