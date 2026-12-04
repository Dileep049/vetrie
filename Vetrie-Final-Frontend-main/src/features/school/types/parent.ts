export type ParentRelation = 'father' | 'mother' | 'guardian'
export type ParentStatus = 'active' | 'inactive'

export interface Parent {
  id: string
  tenantId: string
  schoolId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  relation: ParentRelation
  occupation?: string
  childrenIds: string[]
  childrenNames?: string[]
  address: string
  city: string
  state: string
  pincode: string
  status: ParentStatus
  createdAt: string
  updatedAt: string
}
