import { useEffect } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'

export default function AcademicEnrollmentRedirectPage() {
  const navigate = useNavigate()

  useEffect(() => {
    toast('Select a student from Students, then open Academic Enrollment in their hub.')
    navigate('/students', { replace: true })
  }, [navigate])

  return <Navigate to="/students" replace />
}
