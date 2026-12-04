import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { API_BASE_URL } from '@/constants/app'

interface FormField {
  key: string
  label: string
  type: string
  required: boolean
  options?: string[]
}

interface JobOption {
  id: string
  title: string
  department: string
  description: string
  positions: number
  closingDate?: string
  requisitionId?: string
  applyToken?: string
}

interface CareersConfig {
  schoolName: string
  schoolLogo?: string
  enabled: boolean
  theme: { primaryColor?: string; logoUrl?: string; welcomeText?: string }
  fields: FormField[]
  requiredDocs: string[]
  jobs: JobOption[]
  designation?: string
  department?: string
  jobDescription?: string
}

export default function EmbedCareersPage() {
  const [params] = useSearchParams()
  const key = params.get('key')?.trim() ?? ''
  const token = params.get('token')?.trim() ?? ''

  const [config, setConfig] = useState<CareersConfig | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [jobId, setJobId] = useState('')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; message: string } | null>(null)
  const [step, setStep] = useState<'list' | 'apply'>('list')

  const primary = config?.theme.primaryColor ?? '#0D6B68'

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        if (token) {
          const res = await fetch(`${API_BASE_URL}/public/careers/apply/${encodeURIComponent(token)}`)
          const body = await res.json()
          if (!res.ok || !body.success) throw new Error(body.message ?? 'Failed to load job')
          if (cancelled) return
          setConfig({
            schoolName: body.data.schoolName,
            schoolLogo: body.data.schoolLogo,
            enabled: true,
            theme: body.data.theme || {},
            fields: body.data.fields || [],
            requiredDocs: body.data.requiredDocs || [],
            jobs: [],
            designation: body.data.designation,
            department: body.data.department,
            jobDescription: body.data.jobDescription,
          })
          setStep('apply')
          return
        }
        if (!key) {
          setLoadError('Missing embed key or apply token')
          return
        }
        const res = await fetch(`${API_BASE_URL}/public/careers/config/${encodeURIComponent(key)}`)
        const body = await res.json()
        if (!res.ok || !body.success) throw new Error(body.message ?? 'Failed to load careers')
        if (!cancelled) {
          setConfig(body.data)
          setStep('list')
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load')
      }
    })()
    return () => { cancelled = true }
  }, [key, token])

  const selectedJob = useMemo(
    () => config?.jobs.find((j) => j.id === jobId),
    [config, jobId],
  )

  const canSubmit = useMemo(() => {
    if (!config) return false
    if (!config.enabled && !token) return false
    if (!token && !jobId) return false
    return config.fields.every((field) => {
      if (!field.required) return true
      return Boolean(String(answers[field.key] || '').trim())
    })
  }, [config, answers, token, jobId])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || submitting) return
    setSubmitting(true)
    setStatus(null)
    try {
      const payload: Record<string, unknown> = {
        answers,
        embedPublicKey: key || undefined,
        applyToken: token || selectedJob?.applyToken || undefined,
        jobPostingId: selectedJob?.id || undefined,
      }
      const res = await fetch(`${API_BASE_URL}/public/careers/apply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(key ? { 'X-Embed-Key': key } : {}),
        },
        body: JSON.stringify(payload),
      })
      const body = await res.json()
      if (!res.ok || !body.success) throw new Error(body.message ?? 'Submission failed')
      setAnswers({})
      setStatus({ type: 'ok', message: body.data?.message || 'Application submitted successfully' })
    } catch (err) {
      setStatus({ type: 'err', message: err instanceof Error ? err.message : 'Submission failed' })
    } finally {
      setSubmitting(false)
    }
  }

  if (loadError) {
    return <div className="min-h-screen grid place-items-center p-6 text-sm text-red-600">{loadError}</div>
  }
  if (!config) {
    return <div className="min-h-screen grid place-items-center p-6 text-sm text-slate-500">Loading careers…</div>
  }

  if (!config.enabled && !token) {
    return (
      <div className="min-h-screen grid place-items-center p-6">
        <div className="max-w-md text-center space-y-2">
          <h1 className="text-lg font-semibold text-slate-800">Careers closed</h1>
          <p className="text-sm text-slate-500">
            {config.schoolName} is not accepting website applications right now.
          </p>
        </div>
      </div>
    )
  }

  const heading = token
    ? (config.designation || 'Apply')
    : (config.theme.welcomeText || 'Careers')

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-2">
          {(config.theme.logoUrl || config.schoolLogo) && (
            <img
              src={config.theme.logoUrl || config.schoolLogo}
              alt=""
              className="h-10 w-auto object-contain"
            />
          )}
          <p className="text-xs uppercase tracking-wide text-slate-500">{config.schoolName}</p>
          <h1 className="text-xl font-semibold" style={{ color: primary }}>{heading}</h1>
          {token ? (
            <p className="text-sm text-slate-600">
              {[config.department, config.jobDescription].filter(Boolean).join(' — ')
                || 'Apply for this open position.'}
            </p>
          ) : (
            <p className="text-sm text-slate-600">
              Browse open roles and apply online. Only website-posted jobs are listed here.
            </p>
          )}
        </div>

        {!token && step === 'list' && (
          <div className="space-y-3">
            {config.jobs.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                No open roles right now. Check back soon.
              </div>
            )}
            {config.jobs.map((job) => (
              <button
                key={job.id}
                type="button"
                className="w-full text-left rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-slate-300 transition-colors"
                onClick={() => {
                  setJobId(job.id)
                  setStatus(null)
                  setStep('apply')
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{job.title}</p>
                    <p className="text-sm text-slate-500 mt-0.5">{job.department}</p>
                  </div>
                  <span
                    className="text-xs font-medium px-2 py-1 rounded-full text-white"
                    style={{ background: primary }}
                  >
                    {job.positions} open
                  </span>
                </div>
                {job.description && (
                  <p className="text-sm text-slate-600 mt-3 line-clamp-2">{job.description}</p>
                )}
                {job.closingDate && (
                  <p className="text-xs text-slate-400 mt-2">
                    Closes {String(job.closingDate).slice(0, 10)}
                  </p>
                )}
                <p className="text-sm font-medium mt-3" style={{ color: primary }}>Apply →</p>
              </button>
            ))}
          </div>
        )}

        {(token || step === 'apply') && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            {!token && selectedJob && (
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <button
                  type="button"
                  className="text-sm text-slate-500 hover:text-slate-800"
                  onClick={() => {
                    setStep('list')
                    setStatus(null)
                  }}
                >
                  ← All roles
                </button>
                <h2 className="text-lg font-semibold text-slate-900">{selectedJob.title}</h2>
                <p className="text-sm text-slate-500">{selectedJob.department}</p>
                {selectedJob.description && (
                  <p className="text-sm text-slate-600 mt-2">{selectedJob.description}</p>
                )}
              </div>
            )}

            <form className="space-y-3" onSubmit={onSubmit}>
              {config.fields.map((field) => (
                <div key={field.key}>
                  <label className="block text-sm font-medium mb-1">
                    {field.label}{field.required ? ' *' : ''}
                  </label>
                  {field.type === 'textarea' ? (
                    <textarea
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      rows={3}
                      value={answers[field.key] || ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    />
                  ) : field.type === 'select' ? (
                    <select
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      value={answers[field.key] || ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    >
                      <option value="">Select</option>
                      {(field.options || []).map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={field.type === 'number' ? 'number' : field.type}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      value={answers[field.key] || ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    />
                  )}
                </div>
              ))}

              {config.requiredDocs.length > 0 && (
                <p className="text-xs text-slate-500">
                  Documents typically required after shortlisting: {config.requiredDocs.join(', ')}.
                </p>
              )}

              {status && (
                <p className={`text-sm ${status.type === 'ok' ? 'text-green-600' : 'text-red-600'}`}>
                  {status.message}
                </p>
              )}

              <button
                type="submit"
                disabled={!canSubmit || submitting}
                className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                style={{ background: primary }}
              >
                {submitting ? 'Submitting…' : 'Submit application'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
