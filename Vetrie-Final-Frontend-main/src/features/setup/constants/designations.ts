import type { CatalogItem } from '@/features/setup/types'

export type DesignationRbacRole =
  | 'super_admin'
  | 'principal'
  | 'hod'
  | 'teacher'
  | 'accountant'
  | 'admin'
  | 'counsellor'

export const DESIGNATION_CATEGORIES = [
  'Executive Leadership',
  'Programme Coordinators',
  'Teaching & Specialists',
  'Administration & Finance',
  'Academic Leadership',
] as const

export const DESIGNATION_RBAC_ROLES: Array<{ value: DesignationRbacRole; label: string }> = [
  { value: 'super_admin', label: 'Super Admin (super_admin)' },
  { value: 'principal', label: 'Principal (principal)' },
  { value: 'hod', label: 'HOD (hod)' },
  { value: 'teacher', label: 'Teacher (teacher)' },
  { value: 'accountant', label: 'Accountant (accountant)' },
  { value: 'admin', label: 'Admin (admin)' },
  { value: 'counsellor', label: 'Counsellor (counsellor)' },
]

export interface DesignationMetadata {
  category: string
  defaultRole: DesignationRbacRole
  staffCategory: 'academic' | 'non_academic'
  department?: string
}

const RAW_SPECS: Array<{ label: string; code: string; meta: DesignationMetadata }> = [
  { label: 'Head of School', code: 'HOS', meta: { category: 'Executive Leadership', defaultRole: 'principal', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Deputy Head of School', code: 'DHOS', meta: { category: 'Executive Leadership', defaultRole: 'principal', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Dean of Studies', code: 'DOS', meta: { category: 'Executive Leadership', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },

  { label: 'IB PYP Coordinator', code: 'PYP-COORD', meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'IB MYP Coordinator', code: 'MYP-COORD', meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'IBDP Coordinator', code: 'IBDP-COORD', meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Cambridge IGCSE Coordinator', code: 'IGCSE-COORD', meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Assessment & Examinations Officer', code: 'AEO', meta: { category: 'Programme Coordinators', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },

  { label: 'Homeroom Teacher', code: 'HRT', meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Subject Facilitator', code: 'SF', meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Teaching Assistant', code: 'TA', meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' } },
  { label: 'EAL Specialist', code: 'EAL', meta: { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic', department: 'Academics' } },
  { label: 'SENCO', code: 'SENCO', meta: { category: 'Teaching & Specialists', defaultRole: 'counsellor', staffCategory: 'academic', department: 'Academics' } },
  { label: 'University & Career Counsellor', code: 'UCC', meta: { category: 'Teaching & Specialists', defaultRole: 'counsellor', staffCategory: 'academic', department: 'Academics' } },

  { label: 'Bursar / Finance Controller', code: 'BFC', meta: { category: 'Administration & Finance', defaultRole: 'accountant', staffCategory: 'non_academic', department: 'Finance' } },
  { label: 'Admissions Officer', code: 'AO', meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' } },
  { label: 'Parent Relations Officer', code: 'PRO', meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' } },
  { label: 'EdTech & Systems Manager', code: 'ETSM', meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'IT' } },

  { label: 'Head of Section', code: 'SEC-HEAD', meta: { category: 'Academic Leadership', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Coordinator', code: 'COORD', meta: { category: 'Academic Leadership', defaultRole: 'hod', staffCategory: 'academic', department: 'Academics' } },
  { label: 'Supervisor', code: 'SUP', meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' } },
  { label: 'Admin Officer', code: 'ADMIN-OFF', meta: { category: 'Administration & Finance', defaultRole: 'admin', staffCategory: 'non_academic', department: 'Administration' } },
]

export const DEFAULT_DESIGNATION_CATALOG_ITEMS: CatalogItem[] = RAW_SPECS.map((spec, order) => ({
  id: `des-${spec.code.toLowerCase()}`,
  label: spec.label,
  code: spec.code,
  active: true,
  order,
  meta: spec.meta as unknown as Record<string, unknown>,
}))

export function mergeDesignationOptions(catalogDesignations?: CatalogItem[]): CatalogItem[] {
  const activeFromCatalog = (catalogDesignations ?? []).filter((d) => d.active !== false)
  if (activeFromCatalog.length === 0) return DEFAULT_DESIGNATION_CATALOG_ITEMS
  const seen = new Set(activeFromCatalog.map((d) => d.label.trim().toLowerCase()))
  const merged = [...activeFromCatalog]
  for (const def of DEFAULT_DESIGNATION_CATALOG_ITEMS) {
    if (!seen.has(def.label.trim().toLowerCase())) {
      merged.push(def)
    }
  }
  return merged
}

export function getDesignationMeta(
  label: string,
  catalogDesignations?: CatalogItem[],
): DesignationMetadata | null {
  const target = (label || '').trim().toLowerCase()
  if (!target) return null
  const list = mergeDesignationOptions(catalogDesignations)
  const found = list.find((item) => item.label.trim().toLowerCase() === target)
  const meta = (found?.meta ?? {}) as Partial<DesignationMetadata>
  if (!meta.defaultRole && !meta.category) return null
  return {
    category: String(meta.category ?? 'Teaching & Specialists'),
    defaultRole: (meta.defaultRole ?? 'teacher') as DesignationRbacRole,
    staffCategory: meta.staffCategory === 'non_academic' ? 'non_academic' : 'academic',
    department: meta.department ? String(meta.department) : undefined,
  }
}
