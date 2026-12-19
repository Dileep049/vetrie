import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { operationsService } from '@/features/operations/services/operationsService'
import {
  Button, Card, CardContent, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const STATUS_OPTIONS = ['present', 'absent', 'late', 'half_day', 'on_leave'] as const

export default function StaffAttendancePage() {
  const scope = useTenantScope()
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [department, setDepartment] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [staff, setStaff] = useState<Array<{ id: string; firstName: string; lastName: string; employeeId: string; department: string }>>([])
  const [statusMap, setStatusMap] = useState<Record<string, string>>({})

  const departments = useMemo(
    () => [...new Set(staff.map((s) => s.department).filter(Boolean))],
    [staff],
  )

  const load = async () => {
    setLoading(true)
    try {
      const data = await operationsService.getStaffAttendanceSession({
        date,
        department: department || undefined,
        ...scope,
      })
      setStaff(data.staff || [])
      const next: Record<string, string> = {}
      for (const member of data.staff || []) next[member.id] = 'present'
      for (const record of data.records || []) next[record.staffId] = record.status
      setStatusMap(next)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load attendance')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [date, department, scope.tenantId, scope.schoolId])

  const save = async () => {
    setSaving(true)
    try {
      await operationsService.markStaffAttendance({
        date,
        department: department || undefined,
        records: staff.map((member) => ({
          staffId: member.id,
          staffName: `${member.firstName} ${member.lastName}`,
          employeeId: member.employeeId,
          status: statusMap[member.id] || 'present',
        })),
      })
      toast.success('Staff attendance saved')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Staff Attendance" description="Mark daily staff attendance by department. Approved leave auto-marks on_leave." />

      <Card>
        <CardContent className="p-4 flex flex-wrap gap-3 items-end">
          <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
          <div className="min-w-[180px]">
            <p className="text-xs text-[var(--color-muted)] mb-1">Department</p>
            <Select value={department || 'all'} onValueChange={(v) => setDepartment(v === 'all' ? '' : v)}>
              <SelectTrigger><SelectValue placeholder="All" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                {departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>
          <Button onClick={() => void save()} isLoading={saving} disabled={staff.length === 0}>Save attendance</Button>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-bold uppercase tracking-wider text-[#425D78] border-b border-[#D8E7F3] bg-[#F4F9FD]">
                <th className="p-3.5">Employee</th>
                <th className="p-3.5">Department</th>
                <th className="p-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F1F8]">
              {loading && (
                <tr><td className="p-4 text-[#4B6580]" colSpan={3}>Loading…</td></tr>
              )}
              {!loading && staff.length === 0 && (
                <tr><td className="p-4 text-[#4B6580]" colSpan={3}>No active staff found.</td></tr>
              )}
              {staff.map((member) => (
                <tr key={member.id} className="odd:bg-white even:bg-[#FAFDFE] hover:bg-[#EBF7FC]/80 transition-colors">
                  <td className="p-3.5">
                    <p className="font-semibold text-[#071C3D]">{member.firstName} {member.lastName}</p>
                    <p className="text-xs text-[#647D98]">{member.employeeId}</p>
                  </td>
                  <td className="p-3.5">{member.department}</td>
                  <td className="p-3.5">
                    <Select
                      value={statusMap[member.id] || 'present'}
                      onValueChange={(v) => setStatusMap((prev) => ({ ...prev, [member.id]: v }))}
                    >
                      <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((s) => (
                          <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
