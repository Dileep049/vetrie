import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { API_BASE_URL } from '@/constants/app'
import type { ApplicationFormField } from '@/features/school/services/schoolService'

interface PublicApplicationPayload {
  applicationNumber?: string
  status: string
  submitted: boolean
  fields: ApplicationFormField[]
  prefill: Record<string, unknown>
}

export default function EmbedApplicationPage() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''

  const [payload, setPayload] = useState<PublicApplicationPayload | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; message: string } | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!token) {
      setLoadError('Missing application token')
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/public/application/${encodeURIComponent(token)}`)
        const body = await res.json()
        if (!res.ok || !body.success) throw new Error(body.message ?? 'Failed to load application')
        if (cancelled) return
        const data = body.data as PublicApplicationPayload
        setPayload(data)
        const next: Record<string, string> = {}
        for (const field of data.fields ?? []) {
          const raw = data.prefill?.[field.key]
          next[field.key] = raw == null ? '' : String(raw)
        }
        setValues(next)
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load form')
      }
    })()
    return () => { cancelled = true }
  }, [token])

  const canSubmit = useMemo(() => {
    if (!payload || payload.submitted) return false
    return (payload.fields ?? []).every((f) => {
      if (!f.required) return true
      return Boolean((values[f.key] ?? '').trim())
    })
  }, [payload, values])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token || !canSubmit || submitting) return
    setSubmitting(true)
    setStatus(null)
    try {
      const bodyPayload: Record<string, string> = {}
      for (const field of payload?.fields ?? []) {
        bodyPayload[field.key] = (values[field.key] ?? '').trim()
      }
      const res = await fetch(`${API_BASE_URL}/public/application/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      })
      const body = await res.json()
      if (!res.ok || !body.success) throw new Error(body.message ?? 'Submission failed')
      setPayload((prev) => (prev ? { ...prev, submitted: true, status: 'application_submitted' } : prev))
      setStatus({
        type: 'ok',
        message: `Application submitted${body.data?.applicationNumber ? ` (${body.data.applicationNumber})` : ''}.`,
      })
    } catch (err) {
      setStatus({ type: 'err', message: err instanceof Error ? err.message : 'Submission failed' })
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
        <p className="text-sm text-slate-500">Loading application…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-white py-10 px-4">
      <div className="mx-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Student Application</h1>
        <p className="mt-1 text-sm text-slate-500">
          {payload.applicationNumber ? `Application ${payload.applicationNumber}` : 'Complete the form below'}
        </p>

        {payload.submitted ? (
          <div className="mt-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            This application has already been submitted. Thank you.
          </div>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={(e) => void onSubmit(e)}>
            {(payload.fields ?? []).map((field) => (
              <div key={field.key}>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {field.label}
                  {field.required ? <span className="text-red-500"> *</span> : null}
                </label>
                {field.type === 'textarea' ? (
                  <textarea
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600"
                    rows={3}
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
                    required={field.required}
                  />
                ) : field.type === 'select' ? (
                  <select
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600"
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
                    required={field.required}
                  >
                    <option value="">Select…</option>
                    {(field.options ?? []).map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={field.type}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600"
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
                    required={field.required}
                  />
                )}
              </div>
            ))}

            {status && (
              <p className={`text-sm ${status.type === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>
                {status.message}
              </p>
            )}

            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {submitting ? 'Submitting…' : 'Submit application'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
