import type { StudentProfileSectionKey } from '../../types/student'

export const STUDENT_HUB_TABS = [
  { id: 'profile', label: 'Profile', section: 'personal' as StudentProfileSectionKey },
  { id: 'enrollment', label: 'Academic Enrollment', section: 'academic_enrollment' as StudentProfileSectionKey },
  { id: 'documents', label: 'Documents', section: 'documents' as StudentProfileSectionKey },
  { id: 'tracking', label: 'Academic Tracking', section: 'academic_tracking' as StudentProfileSectionKey },
  { id: 'communication', label: 'Communication', section: 'communication' as StudentProfileSectionKey },
  { id: 'discipline', label: 'Discipline & Behaviour', section: 'discipline' as StudentProfileSectionKey },
  { id: 'health', label: 'Health', section: 'health' as StudentProfileSectionKey },
  { id: 'finance', label: 'Finance', section: 'finance' as StudentProfileSectionKey },
  { id: 'status', label: 'Status', section: 'personal' as StudentProfileSectionKey },
] as const

export type StudentHubTabId = typeof STUDENT_HUB_TABS[number]['id']
