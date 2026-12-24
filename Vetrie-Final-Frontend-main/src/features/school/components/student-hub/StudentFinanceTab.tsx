import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Trash2 } from 'lucide-react'
import { useStudentHub } from './hubContext'
import { useStudentFinance, useStudentFinanceMutations } from '../../hooks/useSchool'
import { formatCurrency, formatDate } from '@/features/super-admin/utils/formatters'
import { Section, Field } from './shared'
import { FeePaymentStatusBadge } from '@/features/finance/components/StatusBadges'
import {
  STUDENT_REFUND_STATUS_LABELS,
  STUDENT_SCHOLARSHIP_TYPE_LABELS,
  type StudentScholarshipType,
} from '../../types/student'
import {
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Badge,
} from '@/components/ui'

const SCHOLARSHIP_TYPES: StudentScholarshipType[] = ['merit', 'need_based', 'sports', 'other']

export function StudentFinanceTab() {
  const { studentId, canUpdate, canSection, readOnly } = useStudentHub()
  const canViewFinance = canSection('finance', 'view')
  const { data: finance, isLoading, isError, refetch } = useStudentFinance(
    canViewFinance ? studentId : null,
  )
  const {
    linkFeePlan,
    saveScholarship,
    deleteScholarship,
    addRefund,
    updateRefund,
  } = useStudentFinanceMutations()

  const [selectedPlanId, setSelectedPlanId] = useState('')
  const [scholarshipName, setScholarshipName] = useState('')
  const [scholarshipType, setScholarshipType] = useState<StudentScholarshipType>('merit')
  const [scholarshipAmount, setScholarshipAmount] = useState('')
  const [scholarshipYear, setScholarshipYear] = useState('')
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReason, setRefundReason] = useState('')
  const [refundPaymentId, setRefundPaymentId] = useState('')

  const canManage = Boolean(
    finance?.canManageFinance && canSection('finance', 'edit') && canUpdate && !readOnly,
  )

  if (!canViewFinance) {
    return (
      <p className="text-sm text-[var(--color-muted)]">
        You do not have permission to view finance information for this student.
      </p>
    )
  }

  if (isLoading) {
    return <p className="text-sm text-[var(--color-muted)]">Loading finance…</p>
  }

  if (isError || !finance) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-[var(--color-danger)]">Failed to load student finance.</p>
        <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
      </div>
    )
  }

  const planOptions = finance.applicableFeePlans.length > 0
    ? finance.applicableFeePlans
    : finance.linkedFeePlan
      ? [finance.linkedFeePlan]
      : []

  const resetScholarshipForm = () => {
    setScholarshipName('')
    setScholarshipAmount('')
    setScholarshipType('merit')
    setScholarshipYear(finance.academicYear || '')
  }

  const resetRefundForm = () => {
    setRefundAmount('')
    setRefundReason('')
    setRefundPaymentId('')
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--color-muted)]">
          Fee amounts and balances come from the Finance module — this tab links and summarizes them.
        </p>
        <Button asChild size="sm" variant="outline">
          <Link to={finance.feesModulePath}>
            Open Fee Management
            <ExternalLink className="ml-2 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      <Section title="Outstanding summary">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label="Total billed" value={formatCurrency(finance.outstanding.totalBilled)} />
          <Field label="Total paid" value={formatCurrency(finance.outstanding.totalPaid)} />
          <div className="min-w-0">
            <p className="text-xs text-[var(--color-muted)]">Outstanding</p>
            <p className={`text-sm font-medium mt-0.5 ${finance.outstanding.totalDue > 0 ? 'text-[var(--color-danger)]' : ''}`}>
              {formatCurrency(finance.outstanding.totalDue)}
            </p>
          </div>
          <Field
            label="Open items"
            value={`${finance.outstanding.pendingCount} due${finance.outstanding.overdueCount > 0 ? ` · ${finance.outstanding.overdueCount} overdue` : ''}`}
          />
        </div>
      </Section>

      <Section title="Fee plan linkage">
        {finance.linkedFeePlan ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="Linked plan" value={finance.linkedFeePlan.name} />
            <Field label="Amount" value={formatCurrency(finance.linkedFeePlan.amount)} />
            <Field label="Academic year" value={finance.linkedFeePlan.academicYear} />
            <Field label="Due date" value={formatDate(finance.linkedFeePlan.dueDate)} />
          </div>
        ) : (
          <p className="text-sm text-[var(--color-muted)]">
            No fee plan linked.
            {planOptions.length > 0
              ? ` ${planOptions.length} plan(s) match class ${finance.class}.`
              : ' No active fee structures found for this class.'}
          </p>
        )}

        {canManage && planOptions.length > 0 && (
          <div className="flex flex-wrap items-end gap-2 pt-2">
            <div className="min-w-[220px] flex-1">
              <p className="text-xs text-[var(--color-muted)] mb-1">Link fee plan</p>
              <Select
                value={selectedPlanId || finance.feePlanId || ''}
                onValueChange={setSelectedPlanId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select fee plan" />
                </SelectTrigger>
                <SelectContent>
                  {planOptions.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>
                      {plan.name} — {formatCurrency(plan.amount)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              disabled={!selectedPlanId || linkFeePlan.isPending}
              onClick={() => linkFeePlan.mutate({ id: studentId, feePlanId: selectedPlanId })}
            >
              Link plan
            </Button>
            {finance.feePlanId && (
              <Button
                size="sm"
                variant="outline"
                disabled={linkFeePlan.isPending}
                onClick={() => linkFeePlan.mutate({ id: studentId, feePlanId: null })}
              >
                Clear link
              </Button>
            )}
          </div>
        )}
      </Section>

      <Section title="Fee payments">
        {finance.payments.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No fee payment records for this student.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--color-muted)] border-b border-[var(--color-border)]">
                  <th className="py-2 pr-3">Fee</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">Paid</th>
                  <th className="py-2 pr-3">Due</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Due date</th>
                </tr>
              </thead>
              <tbody>
                {finance.payments.map((payment) => (
                  <tr key={payment.id} className="border-b border-[var(--color-border)] last:border-0">
                    <td className="py-2 pr-3 font-medium">{payment.feeName}</td>
                    <td className="py-2 pr-3">{formatCurrency(payment.totalAmount)}</td>
                    <td className="py-2 pr-3">{formatCurrency(payment.paidAmount)}</td>
                    <td className={`py-2 pr-3 ${payment.dueAmount > 0 ? 'text-[var(--color-danger)] font-medium' : ''}`}>
                      {formatCurrency(payment.dueAmount)}
                    </td>
                    <td className="py-2 pr-3">
                      <FeePaymentStatusBadge status={payment.status as import('@/features/finance/types/fees').FeePaymentStatus} />
                    </td>
                    <td className="py-2">{formatDate(payment.dueDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Scholarships">
        {finance.admissionScholarshipHints && (
          <div className="rounded-lg border border-dashed border-[var(--color-border)] p-3 text-sm space-y-1 mb-3">
            <p className="font-medium">From admission</p>
            {finance.admissionScholarshipHints.scholarshipDiscussed && (
              <p className="text-[var(--color-muted)]">Scholarship was discussed during counselling.</p>
            )}
            {finance.admissionScholarshipHints.scholarshipRecommendation && (
              <p className="text-[var(--color-muted)]">Scholarship was recommended at admission.</p>
            )}
          </div>
        )}

        {finance.scholarships.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No scholarships recorded for this student.</p>
        ) : (
          <div className="space-y-2">
            {finance.scholarships.map((scholarship) => (
              <div key={scholarship.id} className="rounded-lg border border-[var(--color-border)] p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{scholarship.name}</p>
                  <Badge variant="secondary" className="capitalize">{scholarship.status}</Badge>
                  <span className="text-xs text-[var(--color-muted)]">
                    {STUDENT_SCHOLARSHIP_TYPE_LABELS[scholarship.type]} · {scholarship.academicYear}
                  </span>
                  {canManage && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto h-7 px-2 text-[var(--color-danger)]"
                      onClick={() => deleteScholarship.mutate({ id: studentId, scholarshipId: scholarship.id })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <p className="mt-1">{formatCurrency(scholarship.amount)}{scholarship.percentage ? ` (${scholarship.percentage}%)` : ''}</p>
                {scholarship.notes && <p className="text-xs text-[var(--color-muted)] mt-1">{scholarship.notes}</p>}
              </div>
            ))}
          </div>
        )}

        {canManage && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--color-border)]">
            <div>
              <p className="text-xs text-[var(--color-muted)] mb-1">Name</p>
              <Input value={scholarshipName} onChange={(e) => setScholarshipName(e.target.value)} placeholder="Scholarship name" />
            </div>
            <div>
              <p className="text-xs text-[var(--color-muted)] mb-1">Type</p>
              <Select value={scholarshipType} onValueChange={(v) => setScholarshipType(v as StudentScholarshipType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SCHOLARSHIP_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{STUDENT_SCHOLARSHIP_TYPE_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <p className="text-xs text-[var(--color-muted)] mb-1">Amount</p>
              <Input type="number" min="0" value={scholarshipAmount} onChange={(e) => setScholarshipAmount(e.target.value)} />
            </div>
            <div>
              <p className="text-xs text-[var(--color-muted)] mb-1">Academic year</p>
              <Input
                value={scholarshipYear || finance.academicYear || ''}
                onChange={(e) => setScholarshipYear(e.target.value)}
                placeholder="e.g. 2025-26"
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                size="sm"
                disabled={!scholarshipName.trim() || !scholarshipAmount || saveScholarship.isPending}
                onClick={() => {
                  saveScholarship.mutate({
                    id: studentId,
                    data: {
                      name: scholarshipName.trim(),
                      type: scholarshipType,
                      amount: Number(scholarshipAmount),
                      academicYear: scholarshipYear || finance.academicYear || '',
                      status: 'active',
                    },
                  }, { onSuccess: resetScholarshipForm })
                }}
              >
                Add scholarship
              </Button>
            </div>
          </div>
        )}
      </Section>

      <Section title="Refunds">
        {finance.refunds.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No refund records for this student.</p>
        ) : (
          <div className="space-y-2">
            {finance.refunds.map((refund) => (
              <div key={refund.id} className="rounded-lg border border-[var(--color-border)] p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{formatCurrency(refund.amount)}</p>
                  <Badge variant="secondary">{STUDENT_REFUND_STATUS_LABELS[refund.status]}</Badge>
                  <span className="text-xs text-[var(--color-muted)]">{formatDate(refund.requestedAt)}</span>
                </div>
                <p className="mt-1">{refund.reason}</p>
                {refund.reference && <p className="text-xs text-[var(--color-muted)] mt-1">Ref: {refund.reference}</p>}
                {canManage && refund.status !== 'processed' && refund.status !== 'rejected' && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {refund.status === 'requested' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateRefund.mutate({
                          id: studentId,
                          refundId: refund.id,
                          data: { status: 'approved' },
                        })}
                      >
                        Approve
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={() => updateRefund.mutate({
                        id: studentId,
                        refundId: refund.id,
                        data: { status: 'processed' },
                      })}
                    >
                      Mark processed
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => updateRefund.mutate({
                        id: studentId,
                        refundId: refund.id,
                        data: { status: 'rejected' },
                      })}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {canManage && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--color-border)]">
            <div>
              <p className="text-xs text-[var(--color-muted)] mb-1">Amount</p>
              <Input type="number" min="0" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
            </div>
            <div>
              <p className="text-xs text-[var(--color-muted)] mb-1">Linked payment (optional)</p>
              <Select value={refundPaymentId || 'none'} onValueChange={(v) => setRefundPaymentId(v === 'none' ? '' : v)}>
                <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {finance.payments.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.feeName} — {formatCurrency(p.paidAmount)} paid</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-[var(--color-muted)] mb-1">Reason</p>
              <Textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} rows={2} />
            </div>
            <div>
              <Button
                size="sm"
                disabled={!refundAmount || !refundReason.trim() || addRefund.isPending}
                onClick={() => {
                  addRefund.mutate({
                    id: studentId,
                    data: {
                      amount: Number(refundAmount),
                      reason: refundReason.trim(),
                      feePaymentId: refundPaymentId || undefined,
                    },
                  }, { onSuccess: resetRefundForm })
                }}
              >
                Record refund request
              </Button>
            </div>
          </div>
        )}
      </Section>
    </div>
  )
}
