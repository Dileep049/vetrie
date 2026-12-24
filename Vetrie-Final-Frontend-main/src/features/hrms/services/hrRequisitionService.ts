import type { ListParams } from '@/features/super-admin/types'
import { apiGet, apiGetPaginated, apiPost, apiPut, apiDelete } from '@/lib/http'
import type { HrRequisition, HrStageAction } from '../types/requisition'

export interface OfferLetterPlaceholder {
  key: string
  label: string
}

export interface OfferLetterTemplate {
  id: string
  tenantId: string
  schoolId: string
  subject: string
  body: string
  placeholders: OfferLetterPlaceholder[]
  createdAt?: string
  updatedAt?: string
}

export interface OfferLetterPreview {
  templateSubject: string
  templateBody: string
  subject: string
  body: string
  placeholders: OfferLetterPlaceholder[]
}

export const hrRequisitionService = {
  async list(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; department?: string; searchBy?: string; export?: boolean } = {}) {
    return apiGetPaginated<HrRequisition>('/hrms/requisitions', params)
  },

  async getFilterOptions(params: { tenantId?: string; schoolId?: string } = {}) {
    return apiGet<import('@/features/school/services/schoolService').HrFilterOptions>('/hrms/requisitions/filter-options', params)
  },

  async create(data: Partial<HrRequisition>) {
    return apiPost<HrRequisition>('/hrms/requisitions', data)
  },

  async update(id: string, data: Partial<HrRequisition>) {
    return apiPut<HrRequisition>(`/hrms/requisitions/${id}`, data)
  },

  async remove(id: string) {
    await apiDelete(`/hrms/requisitions/${id}`)
  },

  async applyStageAction(id: string, action: HrStageAction, data: Record<string, unknown> = {}) {
    return apiPost<HrRequisition>(`/hrms/requisitions/${id}/stage-action`, { action, ...data })
  },

  async getOfferLetterTemplate(tenantId?: string, schoolId?: string) {
    return apiGet<OfferLetterTemplate>('/hrms/offer-letter-template', { tenantId, schoolId })
  },

  async saveOfferLetterTemplate(
    data: { subject: string; body: string },
    tenantId?: string,
    schoolId?: string,
  ) {
    return apiPut<OfferLetterTemplate>(
      `/hrms/offer-letter-template?tenantId=${tenantId ?? ''}&schoolId=${schoolId ?? ''}`,
      data,
    )
  },

  async previewOfferLetter(
    id: string,
    params: { ctc?: string; joiningDate?: string; notes?: string; tenantId?: string; schoolId?: string } = {},
  ) {
    return apiGet<OfferLetterPreview>(`/hrms/requisitions/${id}/offer-preview`, params)
  },
}
