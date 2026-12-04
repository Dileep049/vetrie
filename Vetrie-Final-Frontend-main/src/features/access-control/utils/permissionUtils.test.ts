import { describe, it, expect } from 'vitest'
import {
  buildPermissionId,
  parsePermissionId,
  expandPermissions,
  checkPermission,
  countPermissions,
} from './permissionUtils'

describe('permissionUtils', () => {
  it('builds and parses permission ids', () => {
    expect(buildPermissionId('student', 'read')).toBe('student.read')
    expect(parsePermissionId('student.read')).toEqual({ module: 'student', action: 'read' })
  })

  it('expands wildcard permissions', () => {
    const expanded = expandPermissions(['student.*'])
    expect(expanded).toContain('student.read')
    expect(expanded).toContain('student.create')
    expect(expanded).not.toContain('staff.read')
  })

  it('expands full wildcard', () => {
    const expanded = expandPermissions(['*'])
    expect(expanded.length).toBeGreaterThan(100)
  })

  it('checks specific permission', () => {
    expect(checkPermission(['student.read', 'student.create'], 'student.read')).toBe(true)
    expect(checkPermission(['student.read'], 'student.delete')).toBe(false)
  })

  it('checks module manage permission', () => {
    expect(checkPermission(['student.manage'], 'student.delete')).toBe(true)
  })

  it('counts expanded permissions', () => {
    expect(countPermissions(['student.read', 'staff.read'])).toBe(2)
    expect(countPermissions(['student.*'])).toBe(8)
  })
})
