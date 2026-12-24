import type { CatalogItem } from '../types'

export function gradesForKind(kind: CatalogItem | undefined, span?: 'to-10' | 'to-12'): string[] {
  const meta = (kind?.meta ?? {}) as { grades?: string[]; gradesTo12?: string[] }
  if (span === 'to-12' && meta.gradesTo12?.length) return meta.gradesTo12
  return meta.grades ?? []
}
