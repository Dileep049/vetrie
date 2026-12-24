import { describe, expect, it } from 'vitest'
import { computeClientMinutesLate, formatAttendanceGrade } from '../utils/attendanceUtils'

describe('Attendance Utils', () => {
  it('removes unnecessary Class prefix while preserving nursery and grade names', () => {
    expect(formatAttendanceGrade('Class Grade 1')).toBe('Grade 1')
    expect(formatAttendanceGrade('Class Grade 10')).toBe('Grade 10')
    expect(formatAttendanceGrade('Grade 3')).toBe('Grade 3')
    expect(formatAttendanceGrade('Nursery')).toBe('Nursery')
    expect(formatAttendanceGrade('Pre-K')).toBe('Pre-K')
    expect(formatAttendanceGrade('K1')).toBe('K1')
    expect(formatAttendanceGrade('Class K2')).toBe('K2')
  })

  it('calculates minutes late non-negatively', () => {
    expect(computeClientMinutesLate('08:00', '08:18')).toBe(18)
    expect(computeClientMinutesLate('08:30', '08:15')).toBe(0)
    expect(computeClientMinutesLate('08:00', '09:05')).toBe(65)
  })
})
