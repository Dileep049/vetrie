import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { SchoolModel } from '../models/School.js'
import {
  OfferLetterTemplateModel,
  DEFAULT_OFFER_BODY,
  DEFAULT_OFFER_SUBJECT,
  OFFER_LETTER_PLACEHOLDERS,
} from '../models/OfferLetterTemplate.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'

const TEMPLATE_ROLES = new Set(['hr', 'admin', 'super_admin'])

export type OfferLetterVars = {
  candidateName: string
  designation: string
  department: string
  ctc: string
  joiningDate: string
  schoolName: string
  requisitionNumber: string
  notes: string
}

export function renderOfferLetter(
  subject: string,
  body: string,
  vars: OfferLetterVars,
): { subject: string; body: string } {
  let nextSubject = subject
  let nextBody = body
  for (const { key } of OFFER_LETTER_PLACEHOLDERS) {
    const value = vars[key] ?? ''
    const re = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'gi')
    nextSubject = nextSubject.replace(re, value)
    nextBody = nextBody.replace(re, value)
  }
  return { subject: nextSubject, body: nextBody }
}

function assertCanEditTemplate(req: AuthRequest) {
  const role = req.user?.role
  if (!role || !TEMPLATE_ROLES.has(role)) {
    throw new AppError(403, 'Only HR, Admin, or Super Admin can edit the offer letter template')
  }
}

async function schoolName(schoolId: string): Promise<string> {
  if (!schoolId) return 'School'
  const school = await SchoolModel.findOne({ id: schoolId }).lean()
  return school?.name || 'School'
}

export const offerLetterTemplateService = {
  placeholders: OFFER_LETTER_PLACEHOLDERS,

  async getTemplate(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const schoolId = tenantFilter.schoolId || String(req.query.schoolId || '')
    const tenantId = tenantFilter.tenantId || String(req.query.tenantId || '')
    if (!schoolId || !tenantId) throw new AppError(400, 'School scope required')

    let doc = await OfferLetterTemplateModel.findOne({ tenantId, schoolId }).lean()
    if (!doc) {
      const created = withTimestamps({
        id: `olt-${uuidv4().slice(0, 8)}`,
        tenantId,
        schoolId,
        subject: DEFAULT_OFFER_SUBJECT,
        body: DEFAULT_OFFER_BODY,
      })
      await OfferLetterTemplateModel.create(created)
      return {
        ...created,
        placeholders: [...OFFER_LETTER_PLACEHOLDERS],
      }
    }
    return {
      ...doc,
      placeholders: [...OFFER_LETTER_PLACEHOLDERS],
    }
  },

  async updateTemplate(req: AuthRequest, body: Record<string, unknown>) {
    assertCanEditTemplate(req)
    const tenantFilter = buildTenantFilter(req)
    const schoolId = tenantFilter.schoolId || String(req.query.schoolId || req.body?.schoolId || '')
    const tenantId = tenantFilter.tenantId || String(req.query.tenantId || req.body?.tenantId || '')
    if (!schoolId || !tenantId) throw new AppError(400, 'School scope required')

    const subject = String(body.subject ?? '').trim()
    const letterBody = String(body.body ?? '').trim()
    if (!subject) throw new AppError(400, 'Offer letter subject is required')
    if (!letterBody) throw new AppError(400, 'Offer letter body is required')

    let doc = await OfferLetterTemplateModel.findOne({ tenantId, schoolId })
    if (!doc) {
      doc = new OfferLetterTemplateModel(withTimestamps({
        id: `olt-${uuidv4().slice(0, 8)}`,
        tenantId,
        schoolId,
        subject,
        body: letterBody,
      }))
    } else {
      doc.subject = subject
      doc.body = letterBody
      doc.updatedAt = new Date().toISOString()
    }
    await doc.save()
    return {
      ...doc.toObject(),
      placeholders: OFFER_LETTER_PLACEHOLDERS,
    }
  },

  async previewForRequisition(
    req: AuthRequest,
    vars: Partial<OfferLetterVars> & { schoolId?: string; tenantId?: string },
  ) {
    const template = await this.getTemplate(req)
    const tenantFilter = buildTenantFilter(req)
    const schoolId = vars.schoolId || tenantFilter.schoolId || ''
    const filled = renderOfferLetter(template.subject, template.body, {
      candidateName: vars.candidateName || '',
      designation: vars.designation || '',
      department: vars.department || '',
      ctc: vars.ctc || '',
      joiningDate: vars.joiningDate || '',
      schoolName: vars.schoolName || await schoolName(schoolId),
      requisitionNumber: vars.requisitionNumber || '',
      notes: vars.notes || '',
    })
    return {
      templateSubject: template.subject,
      templateBody: template.body,
      subject: filled.subject,
      body: filled.body,
      placeholders: OFFER_LETTER_PLACEHOLDERS,
    }
  },

  async resolveSchoolName(schoolId: string) {
    return schoolName(schoolId)
  },
}
