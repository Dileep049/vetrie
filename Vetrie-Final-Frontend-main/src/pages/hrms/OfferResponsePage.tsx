import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { API_BASE_URL } from '@/constants/app'

interface PublicOfferPayload {
  candidateName: string
  designation: string
  department: string
  schoolName: string
  joiningDate: string
  ctc: string
  status: string
  offerResponse: 'accepted' | 'declined' | null
  declineReason: string | null
  awaitingResponse: boolean
  declineReasons: string[]
}

export default function OfferResponsePage() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''
  const initialDecision = params.get('decision') === 'reject' ? 'reject' : 'accept'

  const [payload, setPayload] = useState<PublicOfferPayload | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [decision, setDecision] = useState<'accept' | 'reject'>(initialDecision)
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState<{ type: 'accepted' | 'declined'; message: string } | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      setLoadError('This offer link is missing a token.')
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/public/offer-response/${encodeURIComponent(token)}`)
        const body = await res.json()
        if (!res.ok || !body.success) throw new Error(body.message ?? 'Failed to load this offer')
        if (cancelled) return
        setPayload(body.data as PublicOfferPayload)
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load this offer')
      }
    })()
    return () => { cancelled = true }
  }, [token])

  const canSubmit = useMemo(() => {
    if (!payload?.awaitingResponse || submitting) return false
    if (decision === 'reject') {
      if (!reason) return false
      if (reason === 'Other' && !notes.trim()) return false
    }
    return true
  }, [payload, decision, reason, notes, submitting])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token || !canSubmit) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await fetch(`${API_BASE_URL}/public/offer-response/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          reason: decision === 'reject' ? reason : undefined,
          notes: notes.trim() || undefined,
        }),
      })
      const body = await res.json()
      if (!res.ok || !body.success) throw new Error(body.message ?? 'Could not save your response')
      const accepted = body.data?.offerResponse === 'accepted'
      setDone({
        type: accepted ? 'accepted' : 'declined',
        message: accepted
          ? 'Thank you. You have accepted this offer. The school will contact you about onboarding and joining.'
          : 'This offer has been cancelled. Thank you for letting us know.',
      })
      setPayload((prev) => prev
        ? {
            ...prev,
            awaitingResponse: false,
            offerResponse: accepted ? 'accepted' : 'declined',
            declineReason: accepted ? null : reason,
          }
        : prev)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not save your response')
    } finally {
      setSubmitting(false)
    }
  }

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EFF8FD] p-6">
        <p className="text-sm font-medium text-rose-600">{loadError}</p>
      </div>
    )
  }

  if (!payload) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EFF8FD] p-6">
        <p className="text-sm text-[#4B6580]">Loading offer…</p>
      </div>
    )
  }

  const already = payload.offerResponse || done

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#E5F5FC] via-[#F2F9FD] to-[#DDF3FA] py-10 px-4">
      <div className="mx-auto w-full max-w-lg rounded-3xl border border-white bg-white/95 p-7 shadow-[0_24px_60px_-18px_rgba(6,43,85,0.2)] backdrop-blur-xl">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#008C9E]">Candidate Acceptance</p>
        <h1 className="mt-1.5 text-xl font-bold text-[#071C3D]">
          {payload.designation} at {payload.schoolName}
        </h1>
        <p className="mt-1 text-sm text-[#4B6580]">
          {payload.candidateName ? `Hi ${payload.candidateName}. ` : ''}
          {payload.department}{payload.joiningDate ? ` · joining ${payload.joiningDate}` : ''}
          {payload.ctc ? ` · CTC ${payload.ctc}` : ''}
        </p>

        {already && (
          <div className={`mt-6 rounded-xl px-4 py-3 text-sm font-medium ${
            (done?.type || payload.offerResponse) === 'accepted'
              ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border border-[#D8E7F3] bg-[#F2F8FC] text-[#425D78]'
          }`}>
            {done?.message
              || (payload.offerResponse === 'accepted'
                ? 'You have already accepted this offer. The school will be in touch about onboarding and joining.'
                : `This offer was cancelled${payload.declineReason ? ` (${payload.declineReason})` : ''}.`)}
          </div>
        )}

        {!already && payload.awaitingResponse && (
          <form className="mt-6 space-y-4" onSubmit={(e) => void onSubmit(e)}>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDecision('accept')}
                className={`cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                  decision === 'accept'
                    ? 'bg-gradient-to-r from-[#062B55] via-[#07547B] to-[#00A8B5] text-white shadow-sm'
                    : 'border border-[#D5E5F1] bg-white text-[#425D78] hover:border-[#79D8DF]'
                }`}
              >
                Accept
              </button>
              <button
                type="button"
                onClick={() => setDecision('reject')}
                className={`cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                  decision === 'reject'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'border border-[#D5E5F1] bg-white text-[#425D78] hover:border-rose-300'
                }`}
              >
                Reject
              </button>
            </div>

            {decision === 'accept' && (
              <p className="text-sm text-[#4B6580]">
                Confirm to accept this offer. You will move to Onboarding &amp; Joining with the school.
              </p>
            )}

            {decision === 'reject' && (
              <>
                <p className="text-sm text-[#4B6580]">
                  Please select a reason. This will cancel the offer.
                </p>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#425D78]">
                    Reason for rejection <span className="text-rose-500">*</span>
                  </label>
                  <select
                    className="w-full rounded-xl border border-[#CFE0EE] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#00A8B5] focus:ring-4 focus:ring-[#00C9CC]/15"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    required
                  >
                    <option value="">Select a reason…</option>
                    {(payload.declineReasons ?? []).map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </div>
                {reason === 'Other' && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#425D78]">
                      Please specify <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      className="w-full rounded-xl border border-[#CFE0EE] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#00A8B5] focus:ring-4 focus:ring-[#00C9CC]/15"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      required
                    />
                  </div>
                )}
              </>
            )}

            {submitError && <p className="text-sm font-medium text-rose-600">{submitError}</p>}

            <button
              type="submit"
              disabled={!canSubmit}
              className={`w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-md transition-all disabled:opacity-50 ${
                decision === 'reject'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-gradient-to-r from-[#062B55] via-[#07547B] to-[#00B4C2] hover:brightness-110'
              }`}
            >
              {submitting
                ? 'Saving…'
                : decision === 'reject'
                  ? 'Cancel this offer'
                  : 'Confirm acceptance'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
