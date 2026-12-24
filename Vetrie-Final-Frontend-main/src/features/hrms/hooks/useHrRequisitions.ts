import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import type { ListParams } from '@/features/super-admin/types'
import { hrRequisitionService } from '../services/hrRequisitionService'
import type { HrRequisition, HrStageAction } from '../types/requisition'

type Scope = { tenantId?: string; schoolId?: string }

export const hrKeys = {
  all: ['hrms-requisitions'] as const,
  list: (params: ListParams & Scope) => [...hrKeys.all, 'list', params] as const,
}

export function useHrRequisitions(params: ListParams & Scope & { status?: string; department?: string; searchBy?: string } = {}) {
  return useQuery({
    queryKey: hrKeys.list(params),
    queryFn: () => hrRequisitionService.list(params),
    staleTime: 0,
    refetchOnMount: 'always',
  })
}

export function useHrRequisitionFilterOptions(scope: Scope = {}) {
  return useQuery({
    queryKey: [...hrKeys.all, 'filter-options', scope] as const,
    queryFn: () => hrRequisitionService.getFilterOptions(scope),
  })
}

export function useHrRequisitionMutations() {
  const qc = useQueryClient()
  const invalidate = () => qc.invalidateQueries({ queryKey: hrKeys.all })

  const create = useMutation({
    mutationFn: (data: Partial<HrRequisition>) => hrRequisitionService.create(data),
    onSuccess: () => { invalidate(); toast.success('Staff requisition raised') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<HrRequisition> }) =>
      hrRequisitionService.update(id, data),
    onSuccess: () => { invalidate(); toast.success('Requisition updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => hrRequisitionService.remove(id),
    onSuccess: () => { invalidate(); toast.success('Requisition removed') },
    onError: (e: Error) => toast.error(e.message),
  })
  const stage = useMutation({
    mutationFn: ({ id, action, data }: { id: string; action: HrStageAction; data?: Record<string, unknown> }) =>
      hrRequisitionService.applyStageAction(id, action, data),
    onSuccess: (saved, vars) => {
      invalidate()
      if (vars.action === 'post_job') {
        const channel = String(vars.data?.postingChannel || 'website')
        if (channel === 'website' || channel === 'both') {
          const applyUrl = saved.careersApplyUrl
          const boardUrl = saved.careersBoardUrl
          toast.success(
            applyUrl
              ? 'Job posted to website — apply link ready'
              : 'Job posted to website careers board',
            { duration: 5000 },
          )
          if (applyUrl && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText(applyUrl).then(
              () => toast.success('Single-job apply link copied', { duration: 4000 }),
              () => undefined,
            )
          }
          if (boardUrl) {
            toast(`Careers board: ${boardUrl}`, { duration: 6000 })
          }
          return
        }
        toast.success('Job posted for walk-in / dial sourcing')
        return
      }
      if (vars.action === 'release_offer') {
        if (saved.offerEmailSent) toast.success('Offer letter emailed with Accept / Reject buttons')
        else if (saved.offerEmailError) toast.error(`Offer saved, but email failed: ${saved.offerEmailError}`)
        else toast.success('Offer released')
        return
      }
      if (vars.action === 'record_offer_response') {
        toast.success(
          saved.offerResponse === 'declined'
            ? 'Offer cancelled'
            : saved.status === 'onboarding'
              ? 'Candidate accepted — onboarding'
              : 'Candidate response saved',
        )
        return
      }
      toast.success('HR stage updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return { create, update, remove, stage }
}
