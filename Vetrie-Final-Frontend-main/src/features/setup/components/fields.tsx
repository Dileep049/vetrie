import type { ReactNode, SelectHTMLAttributes } from 'react'
import { ArrowRight, Info } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/utils/cn'
import { useWizardNavigation } from './SectionController'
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
      <span className="block text-sm font-medium text-[var(--color-foreground)]">{label}</span>
      {children}
      {hint && <span className="block text-xs text-[var(--color-muted)]">{hint}</span>}
    </label>
  )
}

export const inputClass =
  'flex h-10 w-full rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)] disabled:cursor-not-allowed disabled:opacity-50'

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
    <select {...props} className={cn(inputClass, 'pr-8', className)}>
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
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              on
                ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15 text-[var(--color-foreground)]'
                : 'border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)]',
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
        'rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-5 shadow-sm space-y-4',
        className,
      )}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h3 className="text-base font-semibold">{title}</h3>}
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
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-secondary)]">{eyebrow}</p>
      )}
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      {description && <p className="text-[var(--color-muted)]">{description}</p>}
    </div>
  )
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] px-4 py-3">
      <p className="text-xs text-[var(--color-muted)]">{label}</p>
      <p className="text-lg font-semibold">{value}</p>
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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 px-4 py-3.5 text-sm">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warning)]" />
        <div>
          <p className="font-semibold text-[var(--color-foreground)]">{title}</p>
          <p className="text-xs text-[var(--color-muted)]">{description}</p>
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
