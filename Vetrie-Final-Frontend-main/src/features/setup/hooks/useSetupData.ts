import { useContext, useMemo, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { getSchoolScopeOverride } from '@/services/api'
import type { RootState } from '@/store'
import { resourceService, setupService, setupTemplateService, type ResourceName } from '../services/setupService'
import type {
  AcademicYear,
  BellSchedule,
  CampusBlock,
  CatalogItem,
  CatalogListKey,
  CustomFieldDefinition,
  CustomFieldEntity,
  Department,
  Division,
  Grade,
  Room,
  SchoolCatalog,
  SetupStepId,
  SetupStepState,
  SetupTemplate,
  StaffDuty,
  Subject,
} from '../types'

const noopSubscribe = () => () => {}

/** Reads authenticated schoolId safely even when tests render setup hooks outside Redux <Provider>. */
function useOptionalSchoolId(): string | undefined {
  const reduxCtx = useContext(ReactReduxContext)
  const subscribe = useMemo(
    () => (reduxCtx?.store ? reduxCtx.store.subscribe : noopSubscribe),
    [reduxCtx?.store],
  )
  return useSyncExternalStore(
    subscribe,
    () => (reduxCtx?.store?.getState() as RootState | undefined)?.auth?.user?.schoolId,
    () => undefined,
  )
}

/** Every setup query key carries the target school so tenants & super admins never see cross-school cache. */
export function scopeKey(authSchoolId?: string): string {
  return getSchoolScopeOverride()?.schoolId || authSchoolId || 'self'
}

export const setupKeys = {
  all: ['setup'] as const,
  state: (schoolId?: string) => [...setupKeys.all, scopeKey(schoolId), 'state'] as const,
  catalog: (schoolId?: string) => [...setupKeys.all, scopeKey(schoolId), 'catalog'] as const,
  profile: (schoolId?: string) => [...setupKeys.all, scopeKey(schoolId), 'profile'] as const,
  branding: (schoolId?: string) => [...setupKeys.all, scopeKey(schoolId), 'branding'] as const,
  staff: (schoolId?: string) => [...setupKeys.all, scopeKey(schoolId), 'staff'] as const,
  workload: (schoolId?: string) => [...setupKeys.all, scopeKey(schoolId), 'workload'] as const,
  resource: (name: ResourceName, schoolId?: string) => [...setupKeys.all, scopeKey(schoolId), 'resource', name] as const,
  templates: () => [...setupKeys.all, 'templates'] as const,
}

const QUERY_OPTS = { staleTime: 30_000 }

export function useSetupState(enabled = true) {
  const schoolId = useOptionalSchoolId()
  return useQuery({ queryKey: setupKeys.state(schoolId), queryFn: setupService.getState, enabled, ...QUERY_OPTS })
}

export function useCatalog() {
  const schoolId = useOptionalSchoolId()
  return useQuery({ queryKey: setupKeys.catalog(schoolId), queryFn: setupService.getCatalog, ...QUERY_OPTS })
}

/** Active items of one catalog list, in order. */
export function useCatalogList(key: CatalogListKey): CatalogItem[] {
  const { data } = useCatalog()
  return useMemo(
    () => (data?.[key] ?? []).filter((i) => i.active).sort((a, b) => a.order - b.order),
    [data, key],
  )
}

export function useProfile() {
  const schoolId = useOptionalSchoolId()
  return useQuery({ queryKey: setupKeys.profile(schoolId), queryFn: setupService.getProfile, ...QUERY_OPTS })
}

export function useBranding(enabled = true) {
  const schoolId = useOptionalSchoolId()
  return useQuery({ queryKey: setupKeys.branding(schoolId), queryFn: setupService.getBranding, enabled, staleTime: 5 * 60_000 })
}

export function useStaffOptions() {
  const schoolId = useOptionalSchoolId()
  return useQuery({ queryKey: setupKeys.staff(schoolId), queryFn: setupService.listStaff, staleTime: 60_000 })
}

export function useResource<T>(name: ResourceName, params: Record<string, unknown> = {}) {
  const schoolId = useOptionalSchoolId()
  return useQuery({
    queryKey: [...setupKeys.resource(name, schoolId), params],
    queryFn: () => resourceService.list<T>(name, params),
    ...QUERY_OPTS,
  })
}

export const useYears = () => useResource<AcademicYear>('years')
export const useBellSchedules = () => useResource<BellSchedule>('bellSchedules')
export const useDivisions = () => useResource<Division>('divisions')
export const useGrades = () => useResource<Grade>('grades', { status: 'active', sortBy: 'order', sortOrder: 'asc' })
export const useBlocks = () => useResource<CampusBlock>('blocks')
export const useRooms = () => useResource<Room>('rooms')
export const useDepartments = () => useResource<Department>('departments')
export const useSubjects = () => useResource<Subject>('subjects', { sortBy: 'order', sortOrder: 'asc' })
export const useStaffDuties = () => useResource<StaffDuty>('staffDuties')

export function useCustomFields(entity?: CustomFieldEntity) {
  const query = useResource<CustomFieldDefinition>('customFields', { sortBy: 'order', sortOrder: 'asc' })
  const fields = useMemo(
    () => (query.data ?? []).filter((f) => f.active && (!entity || f.entity === entity)),
    [query.data, entity],
  )
  return { ...query, fields }
}

/** The current academic year (or the newest one while none is marked current). */
export function useCurrentYear() {
  const query = useYears()
  const year = useMemo(() => {
    const list = query.data ?? []
    return list.find((y) => y.isCurrent) ?? list[list.length - 1]
  }, [query.data])
  return { ...query, year }
}

export function useWorkload() {
  const schoolId = useOptionalSchoolId()
  return useQuery({ queryKey: setupKeys.workload(schoolId), queryFn: setupService.listWorkload, ...QUERY_OPTS })
}

export function useInvalidateSetup() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: setupKeys.all })
}

export function useSetupMutations() {
  const qc = useQueryClient()
  const schoolId = useOptionalSchoolId()
  const onSuccess = () => qc.invalidateQueries({ queryKey: setupKeys.all })
  const onError = (e: Error) => toast.error(e.message)

  const init = useMutation({
    mutationFn: setupService.init,
    onSuccess: () => {
      onSuccess()
      toast.success('Setup started')
    },
    onError,
  })
  const setStep = useMutation({
    mutationFn: (v: { stepId: SetupStepId; status: SetupStepState; currentStepId?: SetupStepId }) =>
      setupService.setStep(v.stepId, v.status, v.currentStepId),
    onSuccess: (data) => qc.setQueryData(setupKeys.state(schoolId), data),
    onError,
  })
  const saveStepDraft = useMutation({
    mutationFn: (v: {
      stepNumber: number | SetupStepId
      draft?: Record<string, unknown>
      markCompleted?: boolean
      currentStepId?: SetupStepId
    }) => setupService.saveStepDraft(v.stepNumber, v),
    onSuccess: (data) => qc.setQueryData(setupKeys.state(schoolId), data),
    onError,
  })
  const reset = useMutation({
    mutationFn: setupService.reset,
    onSuccess: () => {
      onSuccess()
      toast.success('Setup has been reset')
    },
    onError,
  })
  const loadSample = useMutation({
    mutationFn: (preset: 'cbse' | 'igcse' | 'combined' = 'combined') => setupService.loadSample(preset),
    onSuccess: () => {
      onSuccess()
      toast.success('Sample school data loaded')
    },
    onError,
  })
  const rollover = useMutation({
    mutationFn: setupService.rollover,
    onSuccess: () => {
      onSuccess()
      toast.success('Academic year rollover applied')
    },
    onError,
  })
  const setOverrides = useMutation({
    mutationFn: setupService.setOverrides,
    onSuccess: (data) => {
      qc.setQueryData(setupKeys.state(schoolId), data)
      qc.invalidateQueries({ queryKey: setupKeys.all })
      toast.success('Setup steps configuration saved')
    },
    onError,
  })
  const handover = useMutation({
    mutationFn: setupService.handover,
    onSuccess: () => {
      onSuccess()
      toast.success('Setup handed over to the school')
    },
    onError,
  })
  const complete = useMutation({
    mutationFn: setupService.complete,
    onSuccess: () => {
      onSuccess()
      toast.success('Setup complete')
    },
    onError,
  })
  return { init, setStep, saveStepDraft, reset, loadSample, rollover, setOverrides, handover, complete }
}

export function useCatalogMutations() {
  const qc = useQueryClient()
  const schoolId = useOptionalSchoolId()
  const updateList = useMutation({
    mutationFn: (v: { key: CatalogListKey; items: Array<Partial<CatalogItem>> }) =>
      setupService.updateCatalogList(v.key, v.items),
    onSuccess: (data: SchoolCatalog) => {
      qc.setQueryData(setupKeys.catalog(schoolId), data)
      toast.success('List saved')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const reset = useMutation({
    mutationFn: (v: { preset: string; keys?: CatalogListKey[] }) => setupService.resetCatalog(v.preset, v.keys),
    onSuccess: (data: SchoolCatalog) => {
      qc.setQueryData(setupKeys.catalog(schoolId), data)
      toast.success('Defaults restored')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { updateList, reset }
}

export function useSetupTemplates(enabled = true) {
  return useQuery({ queryKey: setupKeys.templates(), queryFn: setupTemplateService.list, enabled, ...QUERY_OPTS })
}

export function useSetupTemplateMutations() {
  const qc = useQueryClient()
  const onSuccess = (msg: string) => () => {
    qc.invalidateQueries({ queryKey: setupKeys.templates() })
    toast.success(msg)
  }
  const onError = (e: Error) => toast.error(e.message)
  return {
    create: useMutation({ mutationFn: setupTemplateService.create, onSuccess: onSuccess('Template created'), onError }),
    update: useMutation({
      mutationFn: (v: { id: string; data: Partial<SetupTemplate> }) => setupTemplateService.update(v.id, v.data),
      onSuccess: onSuccess('Template saved'),
      onError,
    }),
    remove: useMutation({ mutationFn: setupTemplateService.remove, onSuccess: onSuccess('Template deleted'), onError }),
  }
}
