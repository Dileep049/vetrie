import { useEffect, useState } from 'react'
import { IndianRupee, Lock, CheckCircle2, Clock } from 'lucide-react'
import type { Admission } from '../types/admission'
import { schoolService } from '../services/schoolService'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { formatCurrency, formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@/components/ui'
import toast from 'react-hot-toast'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  admission: Admission | null
  onSaved: (updated: Admission) => void
  onContinue?: () => void
}

export function RegistrationFeeDialog({
  open,
  onOpenChange,
  admission,
  onSaved,
  onContinue,
}: Props) {
  const { canEditFees } = usePermissions()
  const [amount, setAmount] = useState('')
  const [paymentDate, setPaymentDate] = useState('')
  const [paymentMode, setPaymentMode] = useState('upi')
  const [reference, setReference] = useState('')
  const [remarks, setRemarks] = useState('')
  const [paymentStatus, setPaymentStatus] = useState<'pending' | 'paid'>('paid')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open || !admission) return
    setAmount(admission.registrationFeeAmount ? String(admission.registrationFeeAmount) : '')
    setPaymentDate(
      admission.registrationFeeDate
        ? String(admission.registrationFeeDate).slice(0, 10)
        : new Date().toISOString().slice(0, 10),
    )
    setPaymentMode(admission.registrationFeeMode || 'upi')
    setReference(admission.registrationFeeReference || '')
    setRemarks(admission.registrationFeeRemarks || '')
    setPaymentStatus(admission.registrationFeeConfirmed ? 'paid' : 'pending')
  }, [open, admission])

  if (!admission) return null

  const applicantName = `${admission.applicantFirstName} ${admission.applicantLastName}`.trim()

  async function handleSave() {
    if (!admission) return
    const num = Number(amount)
    if (!Number.isFinite(num) || num <= 0) {
      toast.error('Enter a valid registration fee amount')
      return
    }
    setSaving(true)
    try {
      if (paymentStatus === 'paid') {
        const res = await schoolService.confirmRegistrationFee(admission.id, {
          amount: num,
          paymentDate,
          paymentMode,
          paymentType: paymentMode,
          reference: reference.trim() || undefined,
          remarks: remarks.trim() || undefined,
          sendEmail: false,
        })
        toast.success('Registration fee confirmed by Accounts Team')
        onSaved(res.admission)
      } else {
        const updated = await schoolService.recordRegistrationFee(admission.id, {
          amount: num,
          paymentDate,
          paymentMode,
          paymentType: paymentMode,
          reference: reference.trim() || undefined,
          remarks: remarks.trim() || undefined,
          paymentStatus: 'pending',
        })
        toast.success('Registration fee recorded (awaiting confirmation)')
        onSaved(updated)
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save fee payment')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {canEditFees ? (
              <IndianRupee className="h-5 w-5 text-[#008C95]" />
            ) : (
              <Lock className="h-5 w-5 text-[#008C95]" />
            )}
            {canEditFees ? 'Record Registration Fee' : 'Registration Fee Details'}
          </DialogTitle>
          <DialogDescription>
            {canEditFees
              ? 'Authorized Accounts Team: record or confirm the registration fee receipt.'
              : 'Fee details are managed by the Accounts Team. You have view-only access.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border border-[#CBE0EE] bg-[#EDF6FA]/60 p-3 text-xs">
            <div>
              <p className="text-[#52677D]">Applicant Name</p>
              <p className="font-semibold text-[#082B4C]">{applicantName}</p>
            </div>
            <div>
              <p className="text-[#52677D]">Enquiry ID</p>
              <p className="font-semibold text-[#082B4C]">{admission.enquiryId || '—'}</p>
            </div>
            <div>
              <p className="text-[#52677D]">Application ID</p>
              <p className="font-semibold text-[#082B4C]">{admission.applicationNumber || 'Pending'}</p>
            </div>
          </div>

          {!canEditFees ? (
            <div className="space-y-3">
              <div
                className={`rounded-xl border p-3.5 text-sm flex items-start gap-2.5 ${
                  admission.registrationFeeConfirmed
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : 'border-amber-200 bg-amber-50/70 text-amber-900'
                }`}
              >
                {admission.registrationFeeConfirmed ? (
                  <CheckCircle2 className="h-4 w-4 mt-0.5 text-emerald-600 shrink-0" />
                ) : (
                  <Clock className="h-4 w-4 mt-0.5 text-amber-600 shrink-0" />
                )}
                <div>
                  <p className="font-semibold">
                    {admission.registrationFeeConfirmed
                      ? 'Registration Fee Paid & Confirmed'
                      : 'Awaiting payment confirmation from the Accounts Team.'}
                  </p>
                  <p className="text-xs opacity-90 mt-0.5">
                    Fee details are managed by the Accounts Team. You have view-only access.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl border p-3.5 text-sm">
                <div>
                  <p className="text-xs text-[#52677D]">Registration Fee Amount</p>
                  <p className="font-semibold text-[#0B1F3A]">
                    {admission.registrationFeeAmount
                      ? formatCurrency(admission.registrationFeeAmount)
                      : 'Not recorded'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#52677D]">Payment Status</p>
                  <p className="font-semibold text-[#0B1F3A]">
                    {admission.registrationFeeConfirmed ? 'Paid & Confirmed' : 'Pending Accounts Confirmation'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#52677D]">Payment Date</p>
                  <p className="font-medium text-[#0B1F3A]">
                    {admission.registrationFeeDate ? formatDate(admission.registrationFeeDate) : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#52677D]">Payment Mode</p>
                  <p className="font-medium capitalize text-[#0B1F3A]">
                    {admission.registrationFeeMode || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#52677D]">Reference / Receipt No.</p>
                  <p className="font-medium text-[#0B1F3A]">
                    {admission.registrationFeeReference || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#52677D]">Confirmed By</p>
                  <p className="font-medium text-[#0B1F3A]">
                    {admission.registrationFeeConfirmedBy || admission.registrationFeeRecordedBy || '—'}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Registration Fee Amount (₹) *</Label>
                  <Input
                    type="number"
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g., 1000"
                  />
                </div>
                <div>
                  <Label>Payment Status *</Label>
                  <Select
                    value={paymentStatus}
                    onValueChange={(v) => setPaymentStatus(v as 'pending' | 'paid')}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="paid">Paid & Confirm</SelectItem>
                      <SelectItem value="pending">Pending Confirmation</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Payment Date *</Label>
                  <Input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Payment Mode *</Label>
                  <Select value={paymentMode} onValueChange={setPaymentMode}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="upi">UPI</SelectItem>
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="card">Card</SelectItem>
                      <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                      <SelectItem value="cheque">Cheque</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Reference / Receipt Number</Label>
                <Input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Transaction ID or receipt number"
                />
              </div>
              <div>
                <Label>Remarks</Label>
                <Textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional Accounts team remarks"
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2">
          {!canEditFees ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              {onContinue && (
                <Button
                  onClick={() => {
                    onOpenChange(false)
                    onContinue()
                  }}
                >
                  Continue
                </Button>
              )}
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button disabled={saving} onClick={() => void handleSave()}>
                {saving ? 'Saving...' : 'Save Payment'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
