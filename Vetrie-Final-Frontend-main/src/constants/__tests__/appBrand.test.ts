import { describe, expect, it } from 'vitest'
import { APP_NAME, BRAND_PARENT, BRAND_PRODUCT, normalizeBrandName, withBrandFallback } from '../app'

describe('Centralized Vetriea Eduverse Brand Configuration', () => {
  it('defines the official Vetriea Eduverse brand name', () => {
    expect(BRAND_PARENT).toBe('Vetriea')
    expect(BRAND_PRODUCT).toBe('Eduverse')
    expect(APP_NAME).toBe('Vetriea Eduverse')
  })

  it('expands standalone Eduverse strings without duplicating Vetriea', () => {
    expect(normalizeBrandName('Eduverse')).toBe('Vetriea Eduverse')
    expect(normalizeBrandName('Complete Eduverse for Modern Campuses')).toBe(
      'Complete Vetriea Eduverse for Modern Campuses',
    )
    expect(normalizeBrandName('Eduverse Setup')).toBe('Vetriea Eduverse Setup')
    expect(normalizeBrandName('Vetriea Eduverse')).toBe('Vetriea Eduverse')
    expect(normalizeBrandName('Vetriea Vetriea Eduverse')).toBe('Vetriea Eduverse')
    expect(normalizeBrandName('Vetriea   Vetriea   Eduverse Dashboard')).toBe(
      'Vetriea Eduverse Dashboard',
    )
    expect(normalizeBrandName('')).toBe('Vetriea Eduverse')
    expect(normalizeBrandName(undefined)).toBe('Vetriea Eduverse')
  })

  it('preserves real school names without altering them', () => {
    expect(normalizeBrandName('Springfield Public School')).toBe('Springfield Public School')
    expect(withBrandFallback('Oakridge International School')).toBe('Oakridge International School')
    expect(withBrandFallback('', 'Campus')).toBe('Vetriea Eduverse Campus')
  })
})
