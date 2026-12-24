import type { ReactNode, SelectHTMLAttributes } from 'react'
import { AlertCircle, ArrowRight, Info, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/utils/cn'
import { FieldLabelIcon } from '@/components/ui/fieldLabelIcon'
import { useWizardNavigation } from './sectionControllerHooks'
import type { SetupStepId, StaffOption } from '../types'

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cn('block space-y-1.5', className)}>
      <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--color-foreground)]">
        <FieldLabelIcon label={label} />
        <span>{label}</span>
      </span>
      {children}
      {hint && <span className="block text-xs text-[var(--color-muted)]">{hint}</span>}
    </label>
  )
}

export const inputClass =
  'flex h-10 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-3.5 py-2 text-sm text-[var(--color-foreground)] shadow-[var(--shadow-sm)] transition-all duration-200 hover:border-[var(--color-primary-border)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-4 focus:ring-[var(--color-primary-soft)] disabled:cursor-not-allowed disabled:opacity-50'

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputClass, props.className)} />
}

export function NativeSelect({
  options,
  placeholder,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  options: Array<{ value: string; label: string }>
  placeholder?: string
}) {
  return (
    <select {...props} className={cn(inputClass, 'pr-8 cursor-pointer', className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function StaffSelect({
  staff,
  value,
  onChange,
  placeholder = 'Not assigned',
  className,
  disabled,
}: {
  staff: StaffOption[]
  value?: string
  onChange: (id: string) => void
  placeholder?: string
  className?: string
  disabled?: boolean
}) {
  return (
    <NativeSelect
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={className}
      disabled={disabled}
      options={staff.map((s) => ({
        value: s.id,
        label: s.designation ? `${s.name} · ${s.designation}` : s.name,
      }))}
    />
  )
}

export function ChipToggleGroup({
  options,
  selected,
  onChange,
  minOne = false,
}: {
  options: Array<{ value: string; label: string }>
  selected: string[]
  onChange: (next: string[]) => void
  minOne?: boolean
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = selected.includes(o.value)
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => {
              if (on && minOne && selected.length === 1) return
              onChange(on ? selected.filter((s) => s !== o.value) : [...selected, o.value])
            }}
            className={cn(
              'cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-150',
              on
                ? 'border-transparent bg-[image:var(--color-brand-gradient-r)] text-white shadow-xs'
                : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-foreground)]',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string
  description?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-5 shadow-[var(--shadow-sm)] space-y-4',
        className,
      )}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h3 className="text-base font-bold text-[var(--color-foreground)]">{title}</h3>}
            {description && <p className="mt-0.5 text-sm text-[var(--color-muted)]">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function StepIntro({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  return (
    <div className="space-y-1">
      {eyebrow && (
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-primary)]">{eyebrow}</p>
      )}
      <h2 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)]">{title}</h2>
      {description && <p className="text-sm text-[var(--color-muted)]">{description}</p>}
    </div>
  )
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-4 py-3">
      <p className="text-xs font-medium text-[var(--color-muted)]">{label}</p>
      <p className="mt-0.5 text-lg font-bold text-[var(--color-foreground)]">{value}</p>
    </div>
  )
}

export function PrerequisiteNotice({
  title,
  description,
  stepId,
  actionLabel,
}: {
  title: string
  description: string
  stepId: SetupStepId
  actionLabel: string
}) {
  const goToStep = useWizardNavigation()
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 text-sm">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div>
          <p className="font-semibold text-[#071C3D]">{title}</p>
          <p className="text-xs text-[#4B6580]">{description}</p>
        </div>
      </div>
      {goToStep && (
        <Button size="sm" variant="outline" onClick={() => goToStep(stepId)}>
          {actionLabel} <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  )
}

export function SectionErrorState({
  title = 'Unable to load section',
  error,
  onRetry,
  isRetrying,
}: {
  title?: string
  error?: unknown
  onRetry: () => void
  isRetrying?: boolean
}) {
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'Something went wrong while loading data from the server.'
  return (
    <div
      role="alert"
      className="rounded-2xl border border-[var(--color-danger)]/30 bg-[var(--color-card)] p-8 text-center shadow-[var(--shadow-sm)] space-y-3"
    >
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-danger)]/10 text-[var(--color-danger)]">
        <AlertCircle className="h-5 w-5" />
      </div>
      <div className="space-y-1">
        <p className="text-base font-semibold text-[var(--color-foreground)]">{title}</p>
        <p className="mx-auto max-w-md text-sm text-[var(--color-muted)]">{message}</p>
      </div>
      <Button type="button" variant="outline" size="sm" isLoading={isRetrying} onClick={onRetry}>
        <RotateCcw className="mr-1.5 h-4 w-4" /> Retry
      </Button>
    </div>
  )
}
