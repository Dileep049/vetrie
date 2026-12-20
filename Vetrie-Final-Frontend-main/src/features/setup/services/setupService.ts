import { apiDelete, apiGet, apiGetPaginated, apiPatch, apiPost, apiPut } from '@/lib/http'
import type {
  CatalogItem,
  CatalogListKey,
  RolloverPayload,
  SchoolBranding,
  SchoolCatalog,
  SchoolProfile,
  SetupState,
  SetupStepConfig,
  SetupStepId,
  SetupStepState,
  SetupTemplate,
  StaffOption,
  WorkloadRow,
} from '../types'

/** Paths for the plain CRUD resources behind each setup section. */
export const RESOURCE_PATHS = {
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
} as const

export type ResourceName = keyof typeof RESOURCE_PATHS

export const resourceService = {
  async list<T>(resource: ResourceName, params: Record<string, unknown> = {}): Promise<T[]> {
    const res = await apiGetPaginated<T>(RESOURCE_PATHS[resource], { limit: 100, ...params })
    return res.data
  },
  create<T>(resource: ResourceName, data: unknown): Promise<T> {
    return apiPost<T>(RESOURCE_PATHS[resource], data)
  },
  update<T>(resource: ResourceName, id: string, data: unknown): Promise<T> {
    return apiPut<T>(`${RESOURCE_PATHS[resource]}/${id}`, data)
  },
  remove(resource: ResourceName, id: string): Promise<null> {
    return apiDelete(`${RESOURCE_PATHS[resource]}/${id}`)
  },
}

export const setupService = {
  getState: () => apiGet<SetupState>('/school/setup'),
  init: (data: { templateId?: string; restart?: boolean }) => apiPost<SetupState>('/school/setup/init', data),
  setStep: (stepId: SetupStepId, status: SetupStepState, currentStepId?: SetupStepId) =>
    apiPatch<SetupState>(`/school/setup/steps/${stepId}`, { status, currentStepId }),
  saveStepDraft: (
    stepNumber: number | SetupStepId,
    payload: { draft?: Record<string, unknown>; markCompleted?: boolean; currentStepId?: SetupStepId },
  ) => apiPatch<SetupState>(`/school-setup/step/${stepNumber}`, payload),
  reset: () => apiPost<SetupState>('/school/setup/reset'),
  loadSample: (preset: 'cbse' | 'igcse' | 'combined' = 'combined') =>
    apiPost<SetupState>('/school/setup/sample', { preset }),
  rollover: (payload: RolloverPayload) =>
    apiPost<{ academicYear: unknown; clonedGradesCount: number }>('/school/setup/rollover', payload),
  setOverrides: (stepOverrides: Array<Partial<SetupStepConfig> & { id: SetupStepId }>) =>
    stepOverrides.length === 0
      ? apiPut<SetupState>('/school/setup/overrides', { stepOverrides })
      : apiPut<SetupState>('/school-setup/steps-config', {
          steps: stepOverrides.map((s, i) => ({
            id: s.id,
            stepKey: s.id,
            enabled: s.enabled,
            required: s.required,
            locked: Boolean(s.locked),
            order: s.order ?? i,
          })),
        }),
  handover: (handedOverTo?: string) => apiPost<SetupState>('/school/setup/handover', { handedOverTo }),
  complete: () => apiPost<SetupState>('/school/setup/complete'),

  getCatalog: () => apiGet<SchoolCatalog>('/school/catalog'),
  updateCatalogList: (key: CatalogListKey, items: Array<Partial<CatalogItem>>) =>
    apiPut<SchoolCatalog>(`/school/catalog/${key}`, { items }),
  resetCatalog: (preset: string, keys?: CatalogListKey[]) =>
    apiPost<SchoolCatalog>('/school/catalog/reset', { preset, keys }),

  getProfile: () => apiGet<SchoolProfile>('/school/profile'),
  updateProfile: (data: Partial<SchoolProfile>) => apiPatch<SchoolProfile>('/school/profile', data),
  getBranding: () => apiGet<SchoolBranding>('/school/branding'),
  updateBranding: (data: Partial<SchoolBranding>) => apiPatch<SchoolBranding>('/school/branding', data),
  uploadBrandingAsset: (imageBase64: string, onUploadProgress?: (percent: number) => void) =>
    apiPost<{ url: string }>('/school/branding/asset', { imageBase64 }, { onUploadProgress, timeoutMs: 120_000 }),

  listWorkload: async () => (await apiGetPaginated<WorkloadRow>('/academics/workload', { limit: 100 })).data,
  syncWorkload: async () => (await apiPost<{ data: WorkloadRow[] }>('/academics/workload/sync')).data,
  updateWorkload: (
    id: string,
    data: Partial<
      Pick<
        WorkloadRow,
        | 'teacherId'
        | 'hoursPerWeek'
        | 'allocations'
        | 'sectionCountOverrides'
        | 'lessonSplitPattern'
        | 'resourceRequirements'
      >
    >,
  ) => apiPut<WorkloadRow>(`/academics/workload/${id}`, data),
  approveWorkload: (id: string, stage: 'hod' | 'principal', approved: boolean) =>
    apiPatch<WorkloadRow>(`/academics/workload/${id}/approve`, { stage, approved }),

  createStaff: async (data: {
    firstName: string
    lastName: string
    email: string
    phone: string
    department: string
    designation: string
    staffCategory?: 'academic' | 'non_academic'
  }): Promise<StaffOption> => {
    const created = await apiPost<{
      id: string
      firstName: string
      lastName: string
      designation: string
      department: string
    }>('/school/staff', {
      employeeId: `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
      ...data,
      joiningDate: new Date().toISOString().split('T')[0],
      status: 'active',
      staffCategory: data.staffCategory ?? 'academic',
      address: 'School Campus',
      city: 'Campus City',
      state: 'State',
    })
    return {
      id: created.id,
      name: `${created.firstName} ${created.lastName}`.trim(),
      designation: created.designation,
      department: created.department,
    }
  },

  createRoomsForGrade: (blockId: string, gradeId: string) =>
    apiPost<unknown[]>('/school/rooms/for-grade', { blockId, gradeId }),

  async listStaff(): Promise<StaffOption[]> {
    const res = await apiGetPaginated<{
      id: string
      firstName: string
      lastName: string
      designation: string
      department: string
      status?: string
    }>('/school/staff', { limit: 100, sortBy: 'firstName', sortOrder: 'asc' })
    return res.data
      .filter((s) => !s.status || s.status === 'active' || s.status === 'on_leave')
      .map((s) => ({
        id: s.id,
        name: `${s.firstName} ${s.lastName}`.trim(),
        designation: s.designation,
        department: s.department,
      }))
  },
}

export const setupTemplateService = {
  list: async () => (await apiGetPaginated<SetupTemplate>('/super-admin/setup-templates', { limit: 100 })).data,
  create: (data: Partial<SetupTemplate>) => apiPost<SetupTemplate>('/super-admin/setup-templates', data),
  update: (id: string, data: Partial<SetupTemplate>) => apiPut<SetupTemplate>(`/super-admin/setup-templates/${id}`, data),
  remove: (id: string) => apiDelete(`/super-admin/setup-templates/${id}`),
}
