import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Camera, Trash2 } from 'lucide-react'
import type { StudentProfile, StudentTimelineEventType } from '../types/student'
import { StudentTimelinePanel } from './StudentTimelinePanel'
import { schoolService } from '../services/schoolService'
import { schoolKeys } from '../hooks/useSchool'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { IMAGE_INPUT_ACCEPT, readImageFileAsDataUrl } from '@/utils/fileToDataUrl'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Textarea, UserAvatar,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'
import { cn } from '@/utils/cn'

function Field({ label, value }: { label: string; value?: string | number | boolean | null }) {
  if (value === undefined || value === null || value === '') return null
  const display = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)
  return (
    <div className="min-w-0">
      <p className="text-xs text-[var(--color-muted)]">{label}</p>
      <p className="text-sm font-medium mt-0.5 break-words">{display}</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 space-y-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

interface Props {
  data: StudentProfile
  canUpdate?: boolean
  canManageSensitive?: boolean
  onAddTimelineEvent?: (payload: {
    type: StudentTimelineEventType
    title: string
    description?: string
    occurredAt?: string
  }) => void
  addTimelinePending?: boolean
  onRecordCommunication?: (channel: string, summary: string) => void
  recordCommunicationPending?: boolean
}

export function StudentProfileView({
  data,
  canUpdate,
  canManageSensitive,
  onAddTimelineEvent,
  addTimelinePending,
  onRecordCommunication,
  recordCommunicationPending,
}: Props) {
  const [commChannel, setCommChannel] = useState('phone')
  const [commSummary, setCommSummary] = useState('')
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [avatarProgress, setAvatarProgress] = useState(0)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const qc = useQueryClient()
  const { user, uploadAvatar, removeAvatar } = useAuth()

  const student = data.student
  const showSensitive = Boolean(data.canViewSensitive && canManageSensitive !== false)
  const currentAvatarUrl = student.avatarUrl || student.photographUrl || null
  const isOwnStudentProfile = user?.role === 'student'
  const canAdminManagePhoto = Boolean(
    user && ['admin', 'super_admin', 'principal'].includes(user.role),
  )
  const canEditPhoto = isOwnStudentProfile || canAdminManagePhoto

  const invalidateAvatarViews = () => {
    qc.invalidateQueries({ queryKey: schoolKeys.all })
    qc.invalidateQueries({ queryKey: ['students'] })
    qc.invalidateQueries({ queryKey: ['student'] })
    qc.invalidateQueries({ queryKey: ['academics'] })
    qc.invalidateQueries({ queryKey: ['attendance'] })
    qc.invalidateQueries({ queryKey: ['auth'] })
  }

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setAvatarError(null)
    setAvatarBusy(true)
    setAvatarProgress(0)
    try {
      const payload = await readImageFileAsDataUrl(file)
      if (isOwnStudentProfile) {
        await uploadAvatar(payload, setAvatarProgress)
      } else {
        const uploaded = await schoolService.uploadStudentPhoto(payload, setAvatarProgress)
        await schoolService.updateStudent(student.id, {
          avatarUrl: uploaded.url,
          photographUrl: uploaded.url,
        })
      }
      invalidateAvatarViews()
      toast.success('Student profile photo updated')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update profile photo'
      setAvatarError(msg)
      toast.error(msg)
    } finally {
      setAvatarBusy(false)
      setAvatarProgress(0)
    }
  }

  const handleRemovePhoto = async () => {
    setAvatarBusy(true)
    try {
      if (isOwnStudentProfile) {
        await removeAvatar()
      } else {
        await schoolService.updateStudent(student.id, {
          avatarUrl: null,
          photographUrl: '',
        })
      }
      invalidateAvatarViews()
      toast.success('Student profile photo removed')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove profile photo')
    } finally {
      setAvatarBusy(false)
    }
  }

  const handleComm = () => {
    if (!commSummary.trim() || !onRecordCommunication) return
    onRecordCommunication(commChannel, commSummary.trim())
    setCommSummary('')
  }

  return (
    <div className={cn(
      'lg:h-full lg:min-h-0 lg:grid lg:grid-cols-[1fr_280px]',
    )}
    >
      <div className="p-4 space-y-4 lg:min-h-0 lg:overflow-y-auto">
        <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <UserAvatar
                avatarUrl={currentAvatarUrl}
                firstName={student.firstName}
                lastName={student.lastName}
                size="xl"
              />
              <div className="min-w-0">
                <h2 className="text-lg font-semibold truncate">
                  {student.firstName} {student.lastName}
                </h2>
                <p className="text-sm text-[var(--color-muted)] truncate">
                  {student.studentCode || student.admissionNumber}
                  {student.class ? ` · Class ${student.class}-${student.section || ''}` : ''}
                </p>
                {student.email && (
                  <p className="text-xs text-[var(--color-muted)] truncate mt-0.5">{student.email}</p>
                )}
              </div>
            </div>
            {canEditPhoto && (
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={IMAGE_INPUT_ACCEPT}
                    className="hidden"
                    onChange={handlePhotoSelected}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={avatarBusy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Camera className="h-4 w-4 mr-1.5" />
                    {avatarBusy
                      ? `Uploading ${avatarProgress > 0 ? `${avatarProgress}%` : '…'}`
                      : currentAvatarUrl
                        ? 'Change Photo'
                        : 'Upload Photo'}
                  </Button>
                  {currentAvatarUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={avatarBusy}
                      onClick={handleRemovePhoto}
                    >
                      <Trash2 className="h-4 w-4 mr-1.5" />
                      Remove
                    </Button>
                  )}
                </div>
                {avatarBusy && (
                  <div className="h-1.5 w-36 overflow-hidden rounded-full bg-[var(--color-border)]">
                    <div
                      className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-150"
                      style={{ width: `${Math.max(avatarProgress, 12)}%` }}
                    />
                  </div>
                )}
                {avatarError && (
                  <p role="alert" className="text-xs font-medium text-rose-600">{avatarError}</p>
                )}
              </div>
            )}
          </div>
        </section>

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
            <Field label="Blood group" value={student.bloodGroup} />
            <Field
              label="Address"
              value={[student.address, student.city, student.state, student.pincode].filter(Boolean).join(', ')}
            />
          </div>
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

        {data.academics && (
        <Section title="Academic information">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Field label="Program / course" value={student.program || data.academics.program} />
            <Field
              label="Semester / year"
              value={student.semester || data.academics.semester || student.academicYear || data.academics.academicYear}
            />
            <Field label="Allocated class" value={data.academics.class} />
            <Field label="Section" value={data.academics.section} />
            <Field label="Batch" value={data.academics.batch || student.batch} />
            <Field label="Class teacher" value={data.academics.classTeacherName || student.classTeacherName} />
            <Field
              label="Subjects"
              value={data.academics.subjects.length ? data.academics.subjects.join(', ') : undefined}
            />
            <Field
              label="Core subjects"
              value={(data.academics.coreSubjects?.length ? data.academics.coreSubjects : student.coreSubjects)?.join(', ')}
            />
            <Field
              label="Electives"
              value={(data.academics.electiveSubjects?.length ? data.academics.electiveSubjects : student.electiveSubjects)?.join(', ')}
            />
          </div>

          <div className="pt-2 space-y-2">
            <p className="text-xs font-medium text-[var(--color-muted)]">Faculty / teachers</p>
            {data.academics.faculty.length === 0 ? (
              <p className="text-sm text-[var(--color-muted)]">
                No faculty mapped yet for Class {data.academics.class}-{data.academics.section}. Add timetable slots or LMS courses.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {data.academics.faculty.map((f) => (
                  <div key={f.id} className="rounded-lg border border-[var(--color-border)] p-2 text-sm">
                    <p className="font-medium">{f.name}</p>
                    <p className="text-xs text-[var(--color-muted)]">{f.subjects.join(', ') || '—'}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 space-y-2">
            <p className="text-xs font-medium text-[var(--color-muted)]">LMS courses</p>
            {data.academics.courses.length === 0 ? (
              <p className="text-sm text-[var(--color-muted)]">
                No published courses for Class {data.academics.class}-{data.academics.section}.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {data.academics.courses.map((course) => (
                  <div key={course.id} className="rounded-lg border border-[var(--color-border)] p-2 text-sm">
                    <p className="font-medium">{course.title}</p>
                    <p className="text-xs text-[var(--color-muted)]">
                      {[course.subject, course.teacherName, course.status].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 overflow-x-auto">
            <p className="text-xs font-medium text-[var(--color-muted)] mb-2">Timetable mapping</p>
            {data.academics.timetable.length === 0 ? (
              <p className="text-sm text-[var(--color-muted)]">
                No timetable configured for Class {data.academics.class}-{data.academics.section}.
              </p>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[var(--color-muted)]">
                    <th className="py-1 pr-2">Day</th>
                    <th className="py-1 pr-2">Period</th>
                    <th className="py-1 pr-2">Time</th>
                    <th className="py-1 pr-2">Subject</th>
                    <th className="py-1 pr-2">Teacher</th>
                    <th className="py-1">Room</th>
                  </tr>
                </thead>
                <tbody>
                  {data.academics.timetable.map((slot) => (
                    <tr key={slot.id} className="border-t border-[var(--color-border)]">
                      <td className="py-1.5 pr-2 capitalize">{slot.dayOfWeek}</td>
                      <td className="py-1.5 pr-2">{slot.period}</td>
                      <td className="py-1.5 pr-2">
                        {slot.startTime && slot.endTime ? `${slot.startTime} – ${slot.endTime}` : '—'}
                      </td>
                      <td className="py-1.5 pr-2">{slot.subject}</td>
                      <td className="py-1.5 pr-2">{slot.teacherName || '—'}</td>
                      <td className="py-1.5">{slot.room || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Section>
        )}

        <Section title="Parent / guardian">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Field
              label="Primary parent"
              value={data.parent
                ? `${data.parent.firstName} ${data.parent.lastName}`
                : student.parentName}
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
          <Section title="Medical & sensitive information">
            <p className="text-xs text-[var(--color-muted)]">
              Visible only to Admin, Principal, HR, HOD, and Super Admin.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Aadhaar" value={student.aadhaarNumber} />
              <Field label="Biometric reference" value={student.biometricRef} />
              <Field label="Allergies" value={student.allergies} />
              <Field label="Medications" value={student.medications} />
              <Field label="Special needs" value={student.specialNeeds} />
              <Field label="Medical notes" value={student.medicalNotes} />
            </div>
          </Section>
        )}

        <Section title="Communication history">
          {(student.communicationHistory?.length ?? 0) === 0 && (
            <p className="text-sm text-[var(--color-muted)]">No communication logged yet.</p>
          )}
          <div className="space-y-2">
            {(student.communicationHistory || []).slice(0, 10).map((c) => (
              <div key={c.id} className="rounded-lg border border-[var(--color-border)] p-2 text-sm">
                <p className="text-xs text-[var(--color-muted)]">
                  {c.channel} · {formatDate(c.date)}{c.recordedBy ? ` · ${c.recordedBy}` : ''}
                </p>
                <p>{c.summary}</p>
              </div>
            ))}
          </div>
          {canUpdate && onRecordCommunication && (
            <div className="pt-2 space-y-2 border-t border-[var(--color-border)]">
              <Select value={commChannel} onValueChange={setCommChannel}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="phone">Phone</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                  <SelectItem value="sms">SMS</SelectItem>
                  <SelectItem value="in_person">In person</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <Textarea
                label="Summary"
                value={commSummary}
                onChange={(e) => setCommSummary(e.target.value)}
                placeholder="Call outcome, meeting notes…"
              />
              <Button
                size="sm"
                disabled={recordCommunicationPending || !commSummary.trim()}
                onClick={handleComm}
              >
                Log communication
              </Button>
            </div>
          )}
        </Section>

        <Section title="Recent attendance & results">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-medium text-[var(--color-muted)] mb-1">Attendance</p>
              {data.recentAttendance.length === 0 && (
                <p className="text-sm text-[var(--color-muted)]">No records</p>
              )}
              {data.recentAttendance.slice(0, 8).map((a) => (
                <p key={a.id} className="text-sm">
                  {formatDate(a.date)} — <span className="capitalize">{a.status}</span>
                </p>
              ))}
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--color-muted)] mb-1">Results</p>
              {data.results.length === 0 && (
                <p className="text-sm text-[var(--color-muted)]">No results</p>
              )}
              {data.results.slice(0, 8).map((r) => (
                <p key={r.id} className="text-sm">
                  {r.subject || r.examName}: {r.marksObtained}/{r.maxMarks} ({r.grade})
                </p>
              ))}
            </div>
          </div>
        </Section>
      </div>

      <aside className={cn(
        'border-t lg:border-t-0 lg:border-l border-[var(--color-border)]',
        'p-4 bg-[var(--color-muted)]/5 lg:min-h-0 lg:overflow-y-auto',
      )}
      >
        <StudentTimelinePanel
          events={data.timeline}
          canUpdate={canUpdate}
          isSubmitting={addTimelinePending}
          onAddEvent={onAddTimelineEvent}
        />
      </aside>
    </div>
  )
}
