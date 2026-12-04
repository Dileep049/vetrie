import { useParams } from 'react-router-dom'
import { useStudentHub } from './StudentHubContext'
import { StudentProfileTab } from './StudentProfileTab'
import { StudentEnrollmentTab } from './StudentEnrollmentTab'
import { StudentDocumentsTab } from './StudentDocumentsTab'
import { StudentTrackingTab } from './StudentTrackingTab'
import { StudentCommunicationTab } from './StudentCommunicationTab'
import { StudentDisciplineTab } from './StudentDisciplineTab'
import { StudentHealthTab } from './StudentHealthTab'
import { StudentFinanceTab } from './StudentFinanceTab'
import { StudentStatusTab } from './StudentStatusTab'
import type { StudentHubTabId } from './StudentHubShell'

export function StudentHubTabOutlet() {
  const { tab } = useParams<{ tab: string }>()
  const { data, canManageSensitive } = useStudentHub()

  if (!data) return null

  const activeTab = (tab || 'profile') as StudentHubTabId

  switch (activeTab) {
    case 'enrollment':
      return <StudentEnrollmentTab />
    case 'documents':
      return <StudentDocumentsTab />
    case 'tracking':
      return <StudentTrackingTab />
    case 'communication':
      return <StudentCommunicationTab />
    case 'discipline':
      return <StudentDisciplineTab />
    case 'health':
      return <StudentHealthTab />
    case 'finance':
      return <StudentFinanceTab />
    case 'status':
      return <StudentStatusTab />
    case 'profile':
    default:
      return <StudentProfileTab data={data} canManageSensitive={canManageSensitive} />
  }
}
