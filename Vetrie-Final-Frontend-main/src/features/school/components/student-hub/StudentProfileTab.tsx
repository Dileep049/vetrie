import { NavLink } from 'react-router-dom'
import type { StudentProfile } from '../../types/student'
import { Field, Section, formatDate } from './shared'
import { useStudentHub } from './StudentHubContext'

interface Props {
  data: StudentProfile
  canManageSensitive?: boolean
}

export function StudentProfileTab({ data, canManageSensitive }: Props) {
  const { basePath } = useStudentHub()
  const student = data.student
  const showSensitive = Boolean(data.canViewSensitive && canManageSensitive !== false)

  return (
    <div className="space-y-4 max-w-5xl">
      <Section title="Personal information">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Student ID" value={student.studentCode || student.admissionNumber} />
          <Field label="Admission no." value={student.admissionNumber} />
          <Field label="Roll number" value={student.rollNumber} />
          <Field label="Date of birth" value={formatDate(student.dateOfBirth)} />
          <Field label="Gender" value={student.gender} />
          <Field label="Email" value={student.email} />
          <Field label="Phone" value={student.phone} />
          <Field label="Nationality" value={student.nationality} />
          <Field label="Religion" value={student.religion} />
          <Field label="Mother tongue" value={student.motherTongue} />
          <Field
            label="Address"
            value={[student.address, student.city, student.state, student.pincode].filter(Boolean).join(', ')}
          />
        </div>
        {data.canViewEmergencyHealth && (
          <p className="text-sm mt-3">
            <NavLink to={`${basePath}/health`} className="text-[var(--color-primary)] underline">
              View health records → Health tab
            </NavLink>
          </p>
        )}
      </Section>

      <Section title="Admission information">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Enrollment date" value={formatDate(student.enrollmentDate)} />
          <Field label="Admission link" value={data.admission?.enquiryNumber || data.admission?.id} />
          <Field label="Enrollment no." value={data.admission?.enrollmentNumber} />
          <Field label="Applied for" value={data.admission?.applyingForClass} />
          <Field label="Academic year" value={student.academicYear || data.admission?.preferredAcademicYear} />
          <Field label="Admission status" value={data.admission?.status} />
        </div>
      </Section>

      <Section title="Parent / guardian">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field
            label="Primary parent"
            value={data.parent ? `${data.parent.firstName} ${data.parent.lastName}` : student.parentName}
          />
          <Field label="Relation" value={data.parent?.relation || student.guardianRelation} />
          <Field label="Phone" value={data.parent?.phone || student.guardianPhone} />
          <Field label="Email" value={data.parent?.email} />
          <Field label="Occupation" value={data.parent?.occupation} />
          <Field label="Guardian" value={student.guardianName} />
        </div>
        {(student.emergencyContacts?.length ?? 0) > 0 && (
          <div className="pt-2 space-y-2">
            <p className="text-xs font-medium text-[var(--color-muted)]">Emergency contacts</p>
            {student.emergencyContacts!.map((c, i) => (
              <div key={`${c.phone}-${i}`} className="text-sm rounded-lg border border-[var(--color-border)] p-2">
                <p className="font-medium">{c.name}{c.relation ? ` (${c.relation})` : ''}</p>
                <p className="text-xs text-[var(--color-muted)]">{c.phone}{c.email ? ` · ${c.email}` : ''}</p>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Hostel / transport">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Hostel required" value={student.hostelRequired} />
          <Field label="Hostel block" value={student.hostelBlock} />
          <Field label="Hostel room" value={student.hostelRoom} />
          <Field label="Transport required" value={student.transportRequired} />
          <Field label="Route" value={student.transportRoute} />
          <Field label="Stop" value={student.transportStop} />
        </div>
      </Section>

      {showSensitive && (
        <Section title="Sensitive information">
          <p className="text-xs text-[var(--color-muted)]">
            Visible only to Admin, Principal, HR, HOD, and Super Admin. Health details are on the Health tab.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Aadhaar" value={student.aadhaarNumber} />
            <Field label="Biometric reference" value={student.biometricRef} />
          </div>
        </Section>
      )}
    </div>
  )
}
