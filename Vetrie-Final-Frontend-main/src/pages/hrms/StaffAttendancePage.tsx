import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Download } from 'lucide-react'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaffFilterOptions } from '@/features/school/hooks/useSchool'
import { operationsService } from '@/features/operations/services/operationsService'
import { buildHrSearchFields } from '@/constants/searchFieldConfigs'
import {
  AdvancedSearch,
  Button, Card, CardContent, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const STATUS_OPTIONS = ['present', 'absent', 'late', 'half_day', 'on_leave'] as const

type AttendanceStaffMember = {
  id: string
  firstName: string
  lastName: string
  employeeId: string
  department: string
  designation?: string
  phone?: string
  email?: string
  staffCategory?: string
  joiningDate?: string
  status?: string
}

export default function StaffAttendancePage() {
  const scope = useTenantScope()
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [searchBy, setSearchBy] = useState('all')
  const [searchInput, setSearchInput] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [staff, setStaff] = useState<AttendanceStaffMember[]>([])
  const [statusMap, setStatusMap] = useState<Record<string, string>>({})

  const { data: hrFilterOptions } = useStaffFilterOptions(scope)
  const searchFields = useMemo(
    () => buildHrSearchFields(hrFilterOptions),
    [hrFilterOptions],
  )

  const { tenantId, schoolId } = scope
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await operationsService.getStaffAttendanceSession({
        date,
        search: appliedSearch || undefined,
        searchBy: appliedSearch ? searchBy : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        tenantId,
        schoolId,
      })
      setStaff(data.staff || [])
      const next: Record<string, string> = {}
      for (const member of data.staff || []) next[member.id] = 'present'
      for (const record of data.records || []) {
        if (next[record.staffId] !== undefined) next[record.staffId] = record.status
      }
      setStatusMap(next)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load attendance')
    } finally {
      setLoading(false)
    }
  }, [date, appliedSearch, searchBy, statusFilter, tenantId, schoolId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    setSaving(true)
    try {
      await operationsService.markStaffAttendance({
        date,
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

  const exportAttendance = () => {
    const headers = ['Employee ID', 'Employee Name', 'Department', 'Designation', 'Date', 'Attendance Status']
    const rows = staff.map((member) => [
      member.employeeId,
      `${member.firstName} ${member.lastName}`.trim(),
      member.department,
      member.designation ?? '',
      date,
      statusMap[member.id] || 'present',
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    const csv = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `staff-attendance-${date}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const hasFilters = Boolean(appliedSearch) || statusFilter !== 'all'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Attendance"
        description="Mark daily staff attendance and search across all employee records."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>
            <Button onClick={() => void save()} isLoading={saving} disabled={staff.length === 0}>Save attendance</Button>
          </div>
        }
      />

      <Card className="overflow-hidden">
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div className="flex flex-1 flex-wrap items-end gap-2.5">
              <div className="w-full space-y-1 sm:w-[165px] sm:shrink-0">
                <label className="block text-xs font-semibold text-[var(--color-foreground)]">
                  Attendance Date
                </label>
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10"
                />
              </div>

              <AdvancedSearch
                fields={searchFields}
                searchBy={searchBy}
                searchValue={searchInput}
                onSearchByChange={(next) => {
                  setSearchBy(next)
                  setSearchInput('')
                  setAppliedSearch('')
                }}
                onSearchValueChange={(val) => {
                  setSearchInput(val)
                  const activeType = searchFields.find((f) => f.value === searchBy)?.inputType
                  if (activeType === 'select' || activeType === 'date' || val === '') {
                    setAppliedSearch(val)
                  }
                }}
                onSearch={() => setAppliedSearch(searchInput.trim())}
                onReset={() => {
                  setSearchBy('all')
                  setSearchInput('')
                  setAppliedSearch('')
                  setStatusFilter('all')
                }}
                isFetching={loading}
              />

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[148px] h-10 rounded-xl"><SelectValue placeholder="All Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  {STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span aria-hidden="true" className="hidden xl:block h-6 w-px bg-[var(--color-border)] mx-0.5" />
              <Button variant="outline" size="sm" className="h-10 rounded-xl px-3.5" onClick={exportAttendance} disabled={staff.length === 0}>
                <Download className="h-4 w-4 mr-1.5" />
                Export
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--color-border)] overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] font-bold uppercase tracking-wider text-[var(--color-secondary)] border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)]">
                  <th className="p-3.5">Employee</th>
                  <th className="p-3.5">Department</th>
                  <th className="p-3.5">Designation</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {loading && (
                  <tr><td className="p-4 text-[var(--color-muted)]" colSpan={4}>Loading…</td></tr>
                )}
                {!loading && staff.length === 0 && (
                  <tr>
                    <td className="p-6 text-center text-[var(--color-muted)]" colSpan={4}>
                      {hasFilters ? 'No matching records found.' : 'No active staff found.'}
                    </td>
                  </tr>
                )}
                {!loading && staff.map((member) => (
                  <tr key={member.id} className="odd:bg-[var(--color-card)] even:bg-[var(--color-surface-subtle)]/55 hover:bg-[var(--color-primary-soft)] transition-colors">
                    <td className="p-3.5">
                      <p className="font-semibold text-[var(--color-foreground)]">{member.firstName} {member.lastName}</p>
                      <p className="text-xs text-[var(--color-muted)]">{member.employeeId}</p>
                    </td>
                    <td className="p-3.5">{member.department}</td>
                    <td className="p-3.5 text-[var(--color-muted)]">{member.designation || '—'}</td>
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
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
