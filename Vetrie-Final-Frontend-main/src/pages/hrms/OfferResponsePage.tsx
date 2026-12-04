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
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <p className="text-sm text-red-600">{loadError}</p>
      </div>
    )
  }

  if (!payload) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <p className="text-sm text-slate-500">Loading offer…</p>
      </div>
    )
  }

  const already = payload.offerResponse || done

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-white py-10 px-4">
      <div className="mx-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wide text-teal-700">Candidate Acceptance</p>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">
          {payload.designation} at {payload.schoolName}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {payload.candidateName ? `Hi ${payload.candidateName}. ` : ''}
          {payload.department}{payload.joiningDate ? ` · joining ${payload.joiningDate}` : ''}
          {payload.ctc ? ` · CTC ${payload.ctc}` : ''}
        </p>

        {already && (
          <div className={`mt-6 rounded-lg px-4 py-3 text-sm ${
            (done?.type || payload.offerResponse) === 'accepted'
              ? 'bg-emerald-50 text-emerald-800'
              : 'bg-slate-100 text-slate-700'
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
                className={`rounded-lg px-4 py-2.5 text-sm font-medium ${
                  decision === 'accept'
                    ? 'bg-teal-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700'
                }`}
              >
                Accept
              </button>
              <button
                type="button"
                onClick={() => setDecision('reject')}
                className={`rounded-lg px-4 py-2.5 text-sm font-medium ${
                  decision === 'reject'
                    ? 'bg-red-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-700'
                }`}
              >
                Reject
              </button>
            </div>

            {decision === 'accept' && (
              <p className="text-sm text-slate-600">
                Confirm to accept this offer. You will move to Onboarding &amp; Joining with the school.
              </p>
            )}

            {decision === 'reject' && (
              <>
                <p className="text-sm text-slate-600">
                  Please select a reason. This will cancel the offer.
                </p>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Reason for rejection <span className="text-red-500">*</span>
                  </label>
                  <select
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600"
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
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      Please specify <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      required
                    />
                  </div>
                )}
              </>
            )}

            {submitError && <p className="text-sm text-red-600">{submitError}</p>}

            <button
              type="submit"
              disabled={!canSubmit}
              className={`w-full rounded-lg px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50 ${
                decision === 'reject' ? 'bg-red-600' : 'bg-teal-700'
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
