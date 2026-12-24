import { Link } from 'react-router-dom'
import { useStudentHub } from './hubContext'
import { formatDate } from '@/features/super-admin/utils/formatters'
import { Section } from './shared'
import { Button } from '@/components/ui'

export function StudentTrackingTab() {
  const { data } = useStudentHub()
  if (!data) return null

  const student = data.student
  const academicEvents = data.timeline.filter((e) =>
    ['academic_progress', 'attendance', 'enrollment'].includes(e.type),
  )
  const publishedResults = data.results

  const attendanceQuery = `?class=${encodeURIComponent(student.class)}&section=${encodeURIComponent(student.section)}`

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" asChild>
          <Link to={`/attendance${attendanceQuery}`}>Open attendance</Link>
        </Button>
        <Button size="sm" variant="outline" asChild>
          <Link to="/results">Open results</Link>
        </Button>
      </div>

      <Section title="Recent attendance">
        {data.recentAttendance.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No attendance records yet.</p>
        ) : (
          <div className="space-y-1">
            {data.recentAttendance.map((a) => (
              <p key={a.id} className="text-sm">
                {formatDate(a.date)} — <span className="capitalize">{a.status}</span>
                {a.remarks ? ` · ${a.remarks}` : ''}
              </p>
            ))}
          </div>
        )}
      </Section>

      <Section title="Results">
        {publishedResults.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No published results yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[var(--color-muted)] border-b border-[var(--color-border)]">
                  <th className="py-2 pr-3">Exam / subject</th>
                  <th className="py-2 pr-3">Marks</th>
                  <th className="py-2">Grade</th>
                </tr>
              </thead>
              <tbody>
                {publishedResults.map((r) => (
                  <tr key={r.id} className="border-b border-[var(--color-border)]">
                    <td className="py-2 pr-3">{r.subject || r.examName}</td>
                    <td className="py-2 pr-3">{r.marksObtained}/{r.maxMarks}</td>
                    <td className="py-2">{r.grade}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Academic timeline">
        {academicEvents.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No academic events logged.</p>
        ) : (
          <div className="space-y-2">
            {academicEvents.slice(0, 20).map((e) => (
              <div key={e.id} className="rounded-lg border border-[var(--color-border)] p-2 text-sm">
                <p className="font-medium">{e.title}</p>
                <p className="text-xs text-[var(--color-muted)] capitalize">
                  {e.type.replace('_', ' ')} · {formatDate(e.occurredAt)}
                </p>
                {e.description && <p className="mt-1">{e.description}</p>}
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}
