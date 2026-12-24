import { createContext, useContext } from 'react'
import type {
  EffectiveStudentPermissionsMap,
  StudentAccessActions,
  StudentProfile,
  StudentProfileSectionKey,
} from '../../types/student'

export interface StudentHubContextValue {
  studentId: string
  basePath: string
  data: StudentProfile | undefined
  isLoading: boolean
  isError: boolean
  refetch: () => void
  canUpdate: boolean
  canManageSensitive: boolean
  canViewEmergencyHealth: boolean
  canViewFullHealth: boolean
  canManageHealth: boolean
  sectionPermissions?: EffectiveStudentPermissionsMap
  canSection: (section: StudentProfileSectionKey, action?: keyof StudentAccessActions) => boolean
  readOnly: boolean
}

export const StudentHubContext = createContext<StudentHubContextValue | null>(null)

export function useStudentHub() {
  const ctx = useContext(StudentHubContext)
  if (!ctx) throw new Error('useStudentHub must be used within StudentHubProvider')
  return ctx
}
