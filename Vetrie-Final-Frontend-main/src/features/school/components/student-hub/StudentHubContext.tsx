import { createContext, useContext } from 'react'
import type { StudentProfile } from '../../types/student'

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
  readOnly: boolean
}

const StudentHubContext = createContext<StudentHubContextValue | null>(null)

export function StudentHubProvider({
  value,
  children,
}: {
  value: StudentHubContextValue
  children: React.ReactNode
}) {
  return (
    <StudentHubContext.Provider value={value}>
      {children}
    </StudentHubContext.Provider>
  )
}

export function useStudentHub() {
  const ctx = useContext(StudentHubContext)
  if (!ctx) throw new Error('useStudentHub must be used within StudentHubProvider')
  return ctx
}
