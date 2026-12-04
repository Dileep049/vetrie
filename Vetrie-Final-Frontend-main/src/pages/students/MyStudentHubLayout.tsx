import { useEffect } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { StudentHubShell } from '@/features/school/components/student-hub/StudentHubShell'

export default function MyStudentHubLayout() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const studentId = user?.studentId

  useEffect(() => {
    if (user?.role === 'student' && !studentId) {
      navigate('/dashboard', { replace: true })
    }
  }, [user?.role, studentId, navigate])

  if (!studentId) {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <StudentHubShell
      studentId={studentId}
      basePath="/my-profile"
      backPath=""
      backLabel=""
      readOnly
      canUpdate={false}
      canManageSensitive={false}
    />
  )
}
