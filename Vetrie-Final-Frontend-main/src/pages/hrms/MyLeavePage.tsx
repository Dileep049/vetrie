import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { operationsService } from '@/features/operations/services/operationsService'
import { useLeaveMutations } from '@/features/operations/hooks/useOperations'
import { LeaveStatusBadge, LeaveTypeBadge } from '@/features/operations/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'
import type { LeaveType } from '@/features/operations/types/hrms'

const TYPES: LeaveType[] = ['casual', 'sick', 'earned', 'unpaid', 'medical']

export default function MyLeavePage() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['my-leave'],
    queryFn: () => operationsService.getMyLeaveRequests(),
  })
  const { apply, action } = useLeaveMutations()

  const [leaveType, setLeaveType] = useState<LeaveType>('casual')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [reason, setReason] = useState('')

  const items = data?.data ?? []

  return (
    <div className="space-y-6">
      <PageHeader title="My Leave" description="Apply for leave and track manager / HR approvals." />

      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-[var(--color-muted)] mb-1">Leave type</p>
            <Select value={leaveType} onValueChange={(v) => setLeaveType(v as LeaveType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Input label="Start date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label="End date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          <div className="sm:col-span-2">
            <Textarea label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
          </div>
          <div>
            <Button
              disabled={!startDate || !reason.trim() || apply.isPending}
              onClick={() => apply.mutate({
                leaveType,
                startDate,
                endDate: endDate || startDate,
                reason: reason.trim(),
              }, { onSuccess: () => { setReason(''); refetch() } })}
            >
              Submit leave
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 space-y-3">
          {isLoading && <p className="text-sm text-[var(--color-muted)]">Loading…</p>}
          {!isLoading && items.length === 0 && (
            <p className="text-sm text-[var(--color-muted)]">No leave applications yet.</p>
          )}
          {items.map((leave) => (
            <div key={leave.id} className="rounded-lg border border-[var(--color-border)] p-3 text-sm space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <LeaveTypeBadge type={leave.leaveType} />
                <LeaveStatusBadge status={leave.status} />
                <span className="text-[var(--color-muted)]">
                  {formatDate(leave.startDate)} – {formatDate(leave.endDate)} ({leave.days}d)
                </span>
              </div>
              <p>{leave.reason}</p>
              {(leave.status === 'pending_manager' || leave.status === 'pending') && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => action.mutate({ id: leave.id, leaveAction: 'cancel' }, { onSuccess: () => refetch() })}
                >
                  Cancel
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
