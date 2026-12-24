import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { JobModel } from '../models/Job.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
import {
  matchesDateExact,
  matchesSelectExact,
  matchesTextPartial,
  resolveAllowlistedSearchBy,
} from '../utils/fieldSearch.js'
import { createEntityService } from './base/entity.service.js'

const JOB_SEARCH_FIELDS = new Set(['all', 'title', 'department', 'postedAt', 'closingDate', 'status'])

const base = createEntityService({
  model: JobModel,
  resource: 'jobs',
  searchKeys: ['title', 'department'],
})

export const jobService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit, search, searchBy: rawSearchBy, sortBy, sortOrder, status, extra } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    if (req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
      throw new AppError(403, 'Tenant scope required')
    }

    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status) filter.status = status
    if (extra.department) filter.department = extra.department

    let items = (await JobModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    if (search) {
      const q = search.toLowerCase()
      const searchBy = resolveAllowlistedSearchBy(rawSearchBy ?? query.searchBy, JOB_SEARCH_FIELDS)
      items = items.filter((job) => {
        switch (searchBy) {
          case 'title':
            return matchesTextPartial(job.title, q)
          case 'department':
            return matchesSelectExact(job.department, q)
          case 'postedAt':
            return matchesDateExact(job.postedAt, q)
          case 'closingDate':
            return matchesDateExact(job.closingDate, q)
          case 'status':
            return matchesSelectExact(job.status, q)
          default:
            return (
              matchesTextPartial(job.title, q) ||
              matchesTextPartial(job.department, q) ||
              matchesTextPartial(job.description, q) ||
              matchesTextPartial(job.status, q)
            )
        }
      })
    }

    const sorted = sortItems(items, sortBy, sortOrder)
    return paginate(sorted, page, limit)
  },
}
