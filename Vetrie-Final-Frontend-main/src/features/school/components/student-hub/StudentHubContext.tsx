import { StudentHubContext, type StudentHubContextValue } from './hubContext'

export type { StudentHubContextValue }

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
