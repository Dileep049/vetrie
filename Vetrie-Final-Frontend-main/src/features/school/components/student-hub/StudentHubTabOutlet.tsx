import { useNavigate, useParams } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useStudentHub } from './hubContext'
import { StudentProfileTab } from './StudentProfileTab'
import { StudentEnrollmentTab } from './StudentEnrollmentTab'
import { StudentDocumentsTab } from './StudentDocumentsTab'
import { StudentTrackingTab } from './StudentTrackingTab'
import { StudentCommunicationTab } from './StudentCommunicationTab'
import { StudentDisciplineTab } from './StudentDisciplineTab'
import { StudentHealthTab } from './StudentHealthTab'
import { StudentFinanceTab } from './StudentFinanceTab'
import { StudentStatusTab } from './StudentStatusTab'
import { STUDENT_HUB_TABS, type StudentHubTabId } from './studentHubTabs'
import { Button } from '@/components/ui'

export function StudentHubTabOutlet() {
  const { tab } = useParams<{ tab: string }>()
  const navigate = useNavigate()
  const { data, canManageSensitive, canSection, basePath } = useStudentHub()

  if (!data) return null

  const activeTab = (tab || 'profile') as StudentHubTabId
  const tabMeta = STUDENT_HUB_TABS.find((t) => t.id === activeTab) ?? STUDENT_HUB_TABS[0]

  if (!canSection(tabMeta.section, 'view')) {
    return (
      <div className="max-w-lg rounded-2xl border border-rose-200 bg-rose-50/70 p-6 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h3 className="text-base font-bold text-[#071C3D]">Access Restricted</h3>
        <p className="text-sm text-[#4B6580]">
          Your role or account policy does not have permission to view the <strong>{tabMeta.label}</strong> section for this student.
        </p>
        <Button size="sm" variant="outline" onClick={() => navigate(`${basePath}/profile`)}>
          Return to Profile
        </Button>
      </div>
    )
  }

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
