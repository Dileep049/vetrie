import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { superAdminService } from '../services/superAdminService'
import type {
  ListParams,
  Tenant,
  School,
  Plan,
  Subscription,
  CreateTenantProvisionPayload,
  UpdateTenantProvisionPayload,
  ResetAdminPasswordPayload,
} from '../types'

export const superAdminKeys = {
  all: ['super-admin'] as const,
  stats: () => [...superAdminKeys.all, 'stats'] as const,
  tenants: (params?: ListParams) => [...superAdminKeys.all, 'tenants', params] as const,
  schools: (params?: ListParams) => [...superAdminKeys.all, 'schools', params] as const,
  plans: (params?: ListParams) => [...superAdminKeys.all, 'plans', params] as const,
  subscriptions: (params?: ListParams) => [...superAdminKeys.all, 'subscriptions', params] as const,
  allTenants: () => [...superAdminKeys.all, 'all-tenants'] as const,
  allSchools: () => [...superAdminKeys.all, 'all-schools'] as const,
  allPlans: () => [...superAdminKeys.all, 'all-plans'] as const,
}

export function useSuperAdminStats() {
  return useQuery({
    queryKey: superAdminKeys.stats(),
    queryFn: () => superAdminService.getStats(),
  })
}

export function useTenants(params: ListParams = {}) {
  return useQuery({
    queryKey: superAdminKeys.tenants(params),
    queryFn: () => superAdminService.getTenants(params),
  })
}

export function useTenantMutations() {
  const qc = useQueryClient()
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: superAdminKeys.all })
  }

  const create = useMutation({
    mutationFn: (data: Omit<Tenant, 'id' | 'schoolCount' | 'createdAt' | 'updatedAt'>) =>
      superAdminService.createTenant(data),
    onSuccess: () => { invalidate(); toast.success('Tenant created successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const update = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string
      data: Partial<Tenant> | UpdateTenantProvisionPayload
    }) => superAdminService.updateTenant(id, data),
    onSuccess: () => {
      invalidate()
      toast.success('School account updated successfully')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const provision = useMutation({
    mutationFn: (data: CreateTenantProvisionPayload) => superAdminService.provisionTenant(data),
    onSuccess: (res) => {
      invalidate()
      toast.success(`School account created (${res.schoolCode}). Admin can sign in with temporary password.`)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const resetAdminPassword = useMutation({
    mutationFn: ({ tenantId, payload }: { tenantId: string; payload: ResetAdminPasswordPayload }) =>
      superAdminService.resetTenantAdminPassword(tenantId, payload),
    onSuccess: (res) => {
      invalidate()
      toast.success(`Temporary password reset for ${res.adminEmail}`)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const resendInvitation = useMutation({
    mutationFn: (tenantId: string) => superAdminService.resendTenantInvitation(tenantId),
    onSuccess: (res) => {
      invalidate()
      if (res.invitationStatus === 'sent') {
        toast.success(`Invitation email sent to ${res.adminEmail}`)
      } else {
        toast.error(res.invitationError || 'Invitation email delivery failed. Check SMTP settings.')
      }
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => superAdminService.deleteTenant(id),
    onSuccess: () => { invalidate(); toast.success('Tenant deleted successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  return { create, provision, resetAdminPassword, resendInvitation, update, remove }
}

export function useSchools(params: ListParams = {}) {
  return useQuery({
    queryKey: superAdminKeys.schools(params),
    queryFn: () => superAdminService.getSchools(params),
  })
}

export function useSchoolMutations() {
  const qc = useQueryClient()
  const invalidate = () => qc.invalidateQueries({ queryKey: superAdminKeys.all })

  const create = useMutation({
    mutationFn: (data: Omit<School, 'id' | 'createdAt' | 'updatedAt' | 'tenantName'>) =>
      superAdminService.createSchool(data),
    onSuccess: () => { invalidate(); toast.success('School created successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<School> }) =>
      superAdminService.updateSchool(id, data),
    onSuccess: () => { invalidate(); toast.success('School updated successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => superAdminService.deleteSchool(id),
    onSuccess: () => { invalidate(); toast.success('School deleted successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const resendInvitation = useMutation({
    mutationFn: (schoolId: string) => superAdminService.resendSchoolInvitation(schoolId),
    onSuccess: (res) => {
      invalidate()
      if (res.invitationStatus === 'sent') {
        toast.success(`Invitation email sent to ${res.adminEmail}`)
      } else {
        toast.error(res.invitationError || 'Invitation email delivery failed. Check SMTP settings.')
      }
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const resetAdminPassword = useMutation({
    mutationFn: ({ schoolId, payload }: { schoolId: string; payload: ResetAdminPasswordPayload }) =>
      superAdminService.resetSchoolAdminPassword(schoolId, payload),
    onSuccess: (res) => {
      invalidate()
      toast.success(`Temporary password reset for ${res.adminEmail}`)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return { create, update, remove, resendInvitation, resetAdminPassword }
}

export function usePlans(params: ListParams = {}) {
  return useQuery({
    queryKey: superAdminKeys.plans(params),
    queryFn: () => superAdminService.getPlans(params),
  })
}

export function usePlanMutations() {
  const qc = useQueryClient()
  const invalidate = () => qc.invalidateQueries({ queryKey: superAdminKeys.all })

  const create = useMutation({
    mutationFn: (data: Omit<Plan, 'id' | 'createdAt' | 'updatedAt'>) =>
      superAdminService.createPlan(data),
    onSuccess: () => { invalidate(); toast.success('Plan created successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Plan> }) =>
      superAdminService.updatePlan(id, data),
    onSuccess: () => { invalidate(); toast.success('Plan updated successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => superAdminService.deletePlan(id),
    onSuccess: () => { invalidate(); toast.success('Plan deleted successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  return { create, update, remove }
}

export function useSubscriptions(params: ListParams = {}) {
  return useQuery({
    queryKey: superAdminKeys.subscriptions(params),
    queryFn: () => superAdminService.getSubscriptions(params),
  })
}

export function useSubscriptionMutations() {
  const qc = useQueryClient()
  const invalidate = () => qc.invalidateQueries({ queryKey: superAdminKeys.all })

  const create = useMutation({
    mutationFn: (
      data: Omit<Subscription, 'id' | 'createdAt' | 'updatedAt' | 'tenantName' | 'schoolName' | 'planName'>,
    ) => superAdminService.createSubscription(data),
    onSuccess: () => { invalidate(); toast.success('Subscription created successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Subscription> }) =>
      superAdminService.updateSubscription(id, data),
    onSuccess: () => { invalidate(); toast.success('Subscription updated successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => superAdminService.deleteSubscription(id),
    onSuccess: () => { invalidate(); toast.success('Subscription deleted successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  return { create, update, remove }
}

export function useAllTenants() {
  return useQuery({ queryKey: superAdminKeys.allTenants(), queryFn: () => superAdminService.getAllTenants() })
}

export function useAllSchools() {
  return useQuery({ queryKey: superAdminKeys.allSchools(), queryFn: () => superAdminService.getAllSchools() })
}

export function useAllPlans() {
  return useQuery({ queryKey: superAdminKeys.allPlans(), queryFn: () => superAdminService.getAllPlans() })
}
