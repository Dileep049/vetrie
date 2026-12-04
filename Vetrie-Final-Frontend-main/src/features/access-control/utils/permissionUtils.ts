import type { Permission, PermissionAction } from '@/types/auth'
import { ALL_PERMISSION_ACTIONS, MODULES } from '@/constants/modules'

export function buildPermissionId(module: string, action: PermissionAction): string {
  return `${module}.${action}`
}

export function parsePermissionId(id: string): { module: string; action: string } {
  const [module, action] = id.split('.')
  return { module: module ?? '', action: action ?? '' }
}

export function generateAllPermissions(): Permission[] {
  const permissions: Permission[] = []
  for (const module of MODULES) {
    for (const action of ALL_PERMISSION_ACTIONS) {
      permissions.push({
        id: buildPermissionId(module, action),
        module,
        action,
        label: `${module} — ${action}`,
      })
    }
  }
  return permissions
}

export function expandPermissions(permissionIds: string[]): string[] {
  const all = generateAllPermissions().map((p) => p.id)
  const expanded = new Set<string>()

  for (const p of permissionIds) {
    if (p === '*' || p === '*.*') {
      all.forEach((id) => expanded.add(id))
      continue
    }
    if (p.endsWith('.*')) {
      const mod = p.replace('.*', '')
      all.filter((id) => id.startsWith(`${mod}.`)).forEach((id) => expanded.add(id))
      continue
    }
    expanded.add(p)
  }

  return Array.from(expanded)
}

export function checkPermission(userPermissions: string[], required: string): boolean {
  if (!userPermissions.length) return false

  if (
    userPermissions.includes('*') ||
    userPermissions.includes('*.*') ||
    userPermissions.includes('manage') ||
    userPermissions.includes('*.manage')
  ) {
    return true
  }

  const expanded = expandPermissions(userPermissions)
  if (expanded.includes(required)) return true

  const { module: reqModule } = parsePermissionId(required)
  if (userPermissions.includes(`${reqModule}.manage`)) return true

  return false
}

export function permissionsToMatrix(permissionIds: string[]): Record<string, Record<string, boolean>> {
  const matrix: Record<string, Record<string, boolean>> = {}
  const expanded = new Set(expandPermissions(permissionIds))

  for (const module of MODULES) {
    matrix[module] = {}
    for (const action of ALL_PERMISSION_ACTIONS) {
      matrix[module][action] = expanded.has(buildPermissionId(module, action))
    }
  }

  return matrix
}

export function matrixToPermissions(matrix: Record<string, Record<string, boolean>>): string[] {
  const ids: string[] = []
  for (const [module, actions] of Object.entries(matrix)) {
    for (const [action, enabled] of Object.entries(actions)) {
      if (enabled) ids.push(buildPermissionId(module, action as PermissionAction))
    }
  }
  return ids
}

export function countPermissions(permissionIds: string[]): number {
  return expandPermissions(permissionIds).length
}
