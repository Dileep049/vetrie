import { describe, it, expect } from 'vitest'
import { formatCurrency, formatDate, formatNumber } from './formatters'

describe('formatters', () => {
  it('formats INR currency', () => {
    expect(formatCurrency(125000)).toMatch(/1,25,000|125,000/)
  })

  it('formats dates', () => {
    const formatted = formatDate('2025-07-02')
    expect(formatted).toContain('2025')
  })

  it('formats numbers with locale', () => {
    expect(formatNumber(2847)).toBe('2,847')
  })
})
