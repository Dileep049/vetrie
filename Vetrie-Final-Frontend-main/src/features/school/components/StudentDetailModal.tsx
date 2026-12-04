import { useMemo } from 'react'
import { type Student, type StudentTimelineEventType } from '../types/student'
import { useStudentProfile, useStudentMutations } from '../hooks/useSchool'
import { StudentStatusBadge } from './StatusBadges'
import { StudentProfileView } from './StudentProfileView'
import {
  Dialog, DialogContent, DialogTitle, DialogDescription,
  Button,
  Avatar, AvatarFallback, AvatarImage,
} from '@/components/ui'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { Pencil, X } from 'lucide-react'

interface Props {
  studentId: string | null
  open: boolean
  onClose: () => void
  canUpdate?: boolean
  canManageSensitive?: boolean
  onEdit?: (student: Student) => void
}

export function StudentDetailModal({
  studentId, open, onClose, canUpdate, canManageSensitive, onEdit,
}: Props) {
  const { data, isLoading, isError, refetch } = useStudentProfile(open ? studentId : null)
  const { addTimeline, recordCommunication } = useStudentMutations()

  const student = data?.student

  const initials = useMemo(() => {
    if (!student) return '?'
    return `${student.firstName?.[0] || ''}${student.lastName?.[0] || ''}`
  }, [student])

  const handleAddTimelineEvent = (payload: {
    type: StudentTimelineEventType
    title: string
    description?: string
    occurredAt?: string
  }) => {
    if (!studentId) return
    addTimeline.mutate({ id: studentId, data: payload })
  }

  const handleRecordCommunication = (channel: string, summary: string) => {
    if (!studentId) return
    recordCommunication.mutate({ id: studentId, data: { channel, summary } })
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-5xl w-[95vw] h-[90vh] max-h-[90vh] p-0 gap-0 overflow-hidden !flex flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] px-4 py-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar className="h-12 w-12">
              {student?.photographUrl && <AvatarImage src={resolveUploadUrl(student.photographUrl)} alt="" />}
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <DialogTitle className="text-base sm:text-lg truncate">
                {student ? `${student.firstName} ${student.lastName}` : 'Student profile'}
              </DialogTitle>
              <DialogDescription className="text-xs truncate">
                {student
                  ? `${student.studentCode || student.admissionNumber} · Class ${student.class}-${student.section} · Roll ${student.rollNumber}`
                  : 'Loading student profile…'}
              </DialogDescription>
            </div>
            {student && <StudentStatusBadge status={student.status} />}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canUpdate && student && onEdit && (
              <Button size="sm" variant="outline" onClick={() => onEdit(student)}>
                <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
              </Button>
            )}
            <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {isLoading && (
          <div className="flex-1 flex items-center justify-center text-sm text-[var(--color-muted)]">
            Loading profile…
          </div>
        )}
        {isError && (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 text-sm">
            <p className="text-[var(--color-danger)]">Failed to load student profile.</p>
            <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
          </div>
        )}

        {data && student && (
          <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
            <StudentProfileView
              data={data}
              canUpdate={canUpdate}
              canManageSensitive={canManageSensitive}
              onAddTimelineEvent={handleAddTimelineEvent}
              addTimelinePending={addTimeline.isPending}
              onRecordCommunication={handleRecordCommunication}
              recordCommunicationPending={recordCommunication.isPending}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
