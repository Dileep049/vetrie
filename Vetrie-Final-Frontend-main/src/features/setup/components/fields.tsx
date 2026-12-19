import type { ReactNode, SelectHTMLAttributes } from 'react'
import { ArrowRight, Info } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/utils/cn'
import { FieldLabelIcon } from '@/components/ui/fieldLabelIcon'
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
      <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#082B4C]">
        <FieldLabelIcon label={label} />
        <span>{label}</span>
      </span>
      {children}
      {hint && <span className="block text-xs text-[var(--color-muted)]">{hint}</span>}
    </label>
  )
}

export const inputClass =
  'flex h-10 w-full rounded-xl border border-[#C9DFEE] bg-white px-3.5 py-2 text-sm text-[#0B1F3A] shadow-[0_2px_8px_-4px_rgba(8,43,76,0.08)] transition-all duration-200 hover:border-[#7CCBDA] focus:outline-none focus:border-[#00C9D2] focus:ring-4 focus:ring-[#00C9D2]/20 disabled:cursor-not-allowed disabled:opacity-50'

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
                ? 'border-transparent bg-gradient-to-r from-[#082B4C] to-[#008C95] text-white shadow-xs'
                : 'border-[#D5E6F2] bg-white text-[#52677D] hover:border-[#00C9D2] hover:text-[#0B1F3A]',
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
            {title && <h3 className="text-base font-bold text-[#0B1F3A]">{title}</h3>}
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
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#008C95]">{eyebrow}</p>
      )}
      <h2 className="text-2xl font-bold tracking-tight text-[#0B1F3A]">{title}</h2>
      {description && <p className="text-sm text-[var(--color-muted)]">{description}</p>}
    </div>
  )
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl border border-[#D8E7F3] bg-[#FAFCFE] px-4 py-3">
      <p className="text-xs font-medium text-[#4B6580]">{label}</p>
      <p className="mt-0.5 text-lg font-bold text-[#071C3D]">{value}</p>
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
