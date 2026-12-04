import { cn } from '@/utils/cn'
import { useCustomFields } from '../hooks/useSetupData'
import type { CustomFieldDefinition, CustomFieldEntity, CustomFieldValues } from '../types'
import { ChipToggleGroup, Field, NativeSelect, TextInput } from './fields'

function FieldInput({
  def,
  value,
  onChange,
}: {
  def: CustomFieldDefinition
  value: unknown
  onChange: (v: unknown) => void
}) {
  switch (def.type) {
    case 'number':
      return (
        <TextInput
          type="number"
          value={value === undefined || value === null ? '' : String(value)}
          onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
        />
      )
    case 'date':
      return <TextInput type="date" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
    case 'boolean':
      return (
        <input
          type="checkbox"
          className="h-4 w-4 accent-[var(--color-primary)]"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
      )
    case 'select':
      return (
        <NativeSelect
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value || undefined)}
          placeholder="Select…"
          options={def.options.map((o) => ({ value: o, label: o }))}
        />
      )
    case 'multiselect':
      return (
        <ChipToggleGroup
          options={def.options.map((o) => ({ value: o, label: o }))}
          selected={Array.isArray(value) ? (value as string[]) : []}
          onChange={onChange}
        />
      )
    default:
      return <TextInput value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
  }
}

/** Renders the school's custom fields for one entity type; renders nothing when none are defined. */
export function CustomFieldsRenderer({
  entity,
  values,
  onChange,
  className,
}: {
  entity: CustomFieldEntity
  values: CustomFieldValues | undefined
  onChange: (next: CustomFieldValues) => void
  className?: string
}) {
  const { fields } = useCustomFields(entity)
  if (!fields.length) return null
  const current = values ?? {}
  return (
    <div className={cn('grid gap-3 sm:grid-cols-2', className)}>
      {fields.map((def) => (
        <Field key={def.id} label={def.required ? `${def.label} *` : def.label}>
          <FieldInput def={def} value={current[def.key]} onChange={(v) => onChange({ ...current, [def.key]: v })} />
        </Field>
      ))}
    </div>
  )
}
