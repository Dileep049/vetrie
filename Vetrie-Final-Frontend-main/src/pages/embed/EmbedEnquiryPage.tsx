import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { API_BASE_URL } from '@/constants/app'

interface EmbedConfig {
  schoolName: string
  schoolLogo?: string
  enabled: boolean
  academicYears?: string[]
  classes?: string[]
  theme: {
    primaryColor?: string
    logoUrl?: string
    welcomeText?: string
  }
}

export default function EmbedEnquiryPage() {
  const [params] = useSearchParams()
  const key = params.get('key')?.trim() ?? ''

  const [config, setConfig] = useState<EmbedConfig | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; message: string } | null>(null)

  const [form, setForm] = useState({
    studentName: '',
    applyingForClass: '',
    parentName: '',
    parentPhone: '',
    parentEmail: '',
    preferredAcademicYear: '',
    notes: '',
  })

  const primary = config?.theme.primaryColor ?? '#0D6B68'
  const welcome = config?.theme.welcomeText ?? 'Student Enquiry'
  const logo = config?.theme.logoUrl ?? config?.schoolLogo

  useEffect(() => {
    if (!key) {
      setLoadError('Missing embed key')
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/public/enquiries/config/${encodeURIComponent(key)}`)
        const body = await res.json()
        if (!res.ok || !body.success) throw new Error(body.message ?? 'Failed to load form')
        if (!cancelled) setConfig(body.data)
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load form')
      }
    })()
    return () => { cancelled = true }
  }, [key])

  const canSubmit = useMemo(() => {
    return Boolean(
      form.studentName.trim()
      && form.applyingForClass.trim()
      && form.parentName.trim()
      && form.parentPhone.trim()
      && form.parentEmail.trim(),
    )
  }, [form])

  const onChange = (field: keyof typeof form) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }))
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!key || !canSubmit || submitting) return
    setSubmitting(true)
    setStatus(null)
    try {
      const res = await fetch(`${API_BASE_URL}/public/enquiries`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Embed-Key': key,
        },
        body: JSON.stringify({
          embedPublicKey: key,
          studentName: form.studentName.trim(),
          applyingForClass: form.applyingForClass.trim(),
          parentName: form.parentName.trim(),
          parentPhone: form.parentPhone.trim(),
          parentEmail: form.parentEmail.trim(),
          preferredAcademicYear: form.preferredAcademicYear.trim() || undefined,
          notes: form.notes.trim() || undefined,
        }),
      })
      const body = await res.json()
      if (!res.ok || !body.success) throw new Error(body.message ?? 'Submission failed')
      const enquiryId = body.data?.enquiryId as string | undefined
      setForm({
        studentName: '',
        applyingForClass: '',
        parentName: '',
        parentPhone: '',
        parentEmail: '',
        preferredAcademicYear: '',
        notes: '',
      })
      setStatus({
        type: 'ok',
        message: enquiryId
          ? `Thank you! Enquiry ${enquiryId} has been submitted.`
          : 'Thank you! Your enquiry has been submitted.',
      })
    } catch (err) {
      setStatus({ type: 'err', message: err instanceof Error ? err.message : 'Something went wrong' })
    } finally {
      setSubmitting(false)
    }
  }

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <p className="text-red-600 text-sm">{loadError}</p>
      </div>
    )
  }

  if (!config) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <p className="text-slate-500 text-sm">Loading enquiry form…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-start justify-center p-4 sm:p-8">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-sm p-6 space-y-3"
      >
        {logo ? (
          <img src={logo} alt={config.schoolName} className="h-12 object-contain mb-1" />
        ) : null}
        <div>
          <h1 className="text-xl font-semibold" style={{ color: primary }}>{welcome}</h1>
          <p className="text-sm text-slate-500 mt-1">{config.schoolName}</p>
        </div>

        <label className="block text-sm font-medium text-slate-700">
          Student name *
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={form.studentName}
            onChange={onChange('studentName')}
            required
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Class / Grade interested *
          {config.classes && config.classes.length > 0 ? (
            <select
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              value={form.applyingForClass}
              onChange={onChange('applyingForClass')}
              required
            >
              <option value="">Select class / grade</option>
              {config.classes.map((cls) => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
          ) : (
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              value={form.applyingForClass}
              onChange={onChange('applyingForClass')}
              required
            />
          )}
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Parent / Guardian name *
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={form.parentName}
            onChange={onChange('parentName')}
            required
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Parent phone *
          <input
            type="tel"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={form.parentPhone}
            onChange={onChange('parentPhone')}
            required
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Parent email *
          <input
            type="email"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={form.parentEmail}
            onChange={onChange('parentEmail')}
            required
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Preferred academic year
          {config.academicYears && config.academicYears.length > 0 ? (
            <select
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              value={form.preferredAcademicYear}
              onChange={onChange('preferredAcademicYear')}
            >
              <option value="">Select academic year</option>
              {config.academicYears.map((yr) => (
                <option key={yr} value={yr}>{yr}</option>
              ))}
            </select>
          ) : (
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              value={form.preferredAcademicYear}
              onChange={onChange('preferredAcademicYear')}
              placeholder="e.g. 2026-27"
            />
          )}
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Message
          <textarea
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            rows={3}
            value={form.notes}
            onChange={onChange('notes')}
          />
        </label>

        <button
          type="submit"
          disabled={!canSubmit || submitting}
          className="w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          style={{ background: primary }}
        >
          {submitting ? 'Submitting…' : 'Submit enquiry'}
        </button>

        {status ? (
          <p className={`text-sm ${status.type === 'ok' ? 'text-green-600' : 'text-red-600'}`}>
            {status.message}
          </p>
        ) : null}
      </form>
    </div>
  )
}
