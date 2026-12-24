import type { Parent, ParentRelation } from '../types/parent'
import type { StudentParentInput } from '../types/student'

export interface StudentParentDraft {
  key: string
  linkId?: string
  parentId?: string
  existingParent?: Partial<Parent>
  relationship: ParentRelation
  isPrimary: boolean
  newParent?: {
    firstName: string
    lastName: string
    fullName: string
    phone: string
    alternatePhone?: string
    email: string
    occupation?: string
    address: string
    city?: string
    state?: string
    pincode?: string
    emergencyContact?: string
  }
}

export function toStudentParentInputs(drafts: StudentParentDraft[]): StudentParentInput[] {
  return drafts.map((d) =>
    d.parentId
      ? {
          parentId: d.parentId,
          relationship: d.relationship,
          isPrimary: d.isPrimary,
        }
      : {
          relationship: d.relationship,
          isPrimary: d.isPrimary,
          newParent: d.newParent,
        },
  )
}
