import { useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStudentProfile, useStudentMutations, useAllParents } from '@/features/school/hooks/useSchool'
import { canViewStudentSensitive } from '@/features/school/types/student'
import type { Student } from '@/features/school/types/student'
import { StudentHubShell } from '@/features/school/components/student-hub/StudentHubShell'
import { StudentFormDialog } from '@/features/school/components/StudentFormDialog'

export default function StudentHubLayout() {
  const { studentId = '' } = useParams<{ studentId: string }>()
  const scope = useTenantScope()
  const { user } = useAuth()
  const { can } = usePermissions()
  const { data } = useStudentProfile(studentId)
  const { data: parents = [] } = useAllParents(scope)
  const { update } = useStudentMutations()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Student | null>(null)

  const canSensitive = canViewStudentSensitive(user?.role, can('student.manage'))

  if (!studentId) {
    return <Navigate to="/students" replace />
  }

  return (
    <>
      <StudentHubShell
        studentId={studentId}
        basePath={`/students/${studentId}`}
        backPath="/students"
        backLabel="Back to students"
        canUpdate={can('student.update')}
        canManageSensitive={canSensitive}
        onEdit={() => {
          if (data?.student) {
            setEditing(data.student)
            setFormOpen(true)
          }
        }}
      />

      <StudentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        student={editing}
        parents={parents}
        tenantId={scope.tenantId}
        schoolId={scope.schoolId}
        canEditSensitive={canSensitive}
        isLoading={update.isPending}
        onSubmit={(formData) => {
          if (!editing) return
          const {
            subjects: _subjects,
            batch: _batch,
            classTeacherId: _classTeacherId,
            classTeacherName: _classTeacherName,
            bloodGroup: _bloodGroup,
            allergies: _allergies,
            medications: _medications,
            medicalNotes: _medicalNotes,
            specialNeeds: _specialNeeds,
            ...formRest
          } = formData
          const selectedParent = parents.find((p) => p.id === formRest.parentId)
          const payload: Partial<Student> = {
            ...formRest,
            ...scope,
            studentCode: formData.studentCode || formData.admissionNumber,
            email: formData.email,
            phone: formData.phone || undefined,
            parentId: formData.parentId || undefined,
            parentName: selectedParent
              ? `${selectedParent.firstName} ${selectedParent.lastName}`
              : editing.parentName,
            enrollmentDate: new Date(formData.enrollmentDate).toISOString(),
            dateOfBirth: formData.dateOfBirth,
            emergencyContacts: formData.emergencyContacts
              ?.filter((c) => c.name?.trim() && c.phone?.trim())
              .map((c) => ({
                name: c.name!.trim(),
                phone: c.phone!.trim(),
                relation: c.relation?.trim() || undefined,
                email: c.email?.trim() || undefined,
              })),
          }
          if (!canSensitive) {
            delete (payload as { biometricRef?: string }).biometricRef
            delete (payload as { aadhaarNumber?: string }).aadhaarNumber
          }
          update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
        }}
      />
    </>
  )
}
