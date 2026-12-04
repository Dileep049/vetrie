import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { ParentModel } from '../models/Parent.js'
import { StudentModel } from '../models/Student.js'
import { User } from '../models/User.js'
import { AppError } from '../utils/response.js'

export async function resolveParentIdForUser(req: AuthRequest): Promise<string | null> {
  if (req.user?.parentId) return req.user.parentId
  if (!req.user) return null
  const user = await User.findOne({ id: req.user.sub }).select('parentId email').lean()
  if (user?.parentId) return user.parentId
  const tenantFilter = buildTenantFilter(req)
  const parent = await ParentModel.findOne({
    ...tenantFilter,
    email: (user?.email || req.user.email || '').toLowerCase(),
  }).select('id').lean()
  return parent?.id ?? null
}

export async function assertParentChildAccess(req: AuthRequest, studentId: string) {
  if (req.user?.role !== 'parent') return
  const children = await listChildrenForRequest(req)
  if (!children.some((c) => c.id === studentId)) {
    throw new AppError(403, 'You can only access your own children')
  }
}

async function listChildrenForRequest(req: AuthRequest) {
  const parentId = await resolveParentIdForUser(req)
  if (!parentId) throw new AppError(403, 'Parent profile is not linked to this account')
  const tenantFilter = buildTenantFilter(req)
  const parent = await ParentModel.findOne({ id: parentId, ...tenantFilter }).lean()
  if (!parent) throw new AppError(404, 'Parent record not found')

  const ids = [...new Set(parent.childrenIds || [])]
  const byIds = ids.length
    ? await StudentModel.find({ id: { $in: ids }, ...tenantFilter }).lean()
    : []
  const byLink = await StudentModel.find({ parentId, ...tenantFilter }).lean()
  const map = new Map<string, typeof byIds[number]>()
  for (const student of [...byIds, ...byLink]) map.set(student.id, student)
  return [...map.values()]
}

export const parentPortalService = {
  async getMe(req: AuthRequest) {
    if (req.user?.role !== 'parent') {
      throw new AppError(403, 'Parent access required')
    }
    const parentId = await resolveParentIdForUser(req)
    if (!parentId) throw new AppError(404, 'Parent profile is not linked to this account')
    const tenantFilter = buildTenantFilter(req)
    const parent = await ParentModel.findOne({ id: parentId, ...tenantFilter }).lean()
    if (!parent) throw new AppError(404, 'Parent record not found')
    return {
      id: parent.id,
      firstName: parent.firstName,
      lastName: parent.lastName,
      email: parent.email,
      phone: parent.phone,
      relation: parent.relation,
    }
  },

  async getChildren(req: AuthRequest) {
    if (req.user?.role !== 'parent') {
      throw new AppError(403, 'Parent access required')
    }
    const children = await listChildrenForRequest(req)
    return children.map((student) => ({
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      class: student.class,
      section: student.section,
      admissionNumber: student.admissionNumber,
      rollNumber: student.rollNumber,
      photographUrl: student.photographUrl,
      status: student.status,
    }))
  },
}
