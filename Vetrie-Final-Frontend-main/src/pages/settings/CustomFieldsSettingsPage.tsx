import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { ArrowDown, ArrowUp, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { Button, Card, CardContent, ConfirmDialog, PageLoader, Switch } from '@/components/ui'
import { cn } from '@/utils/cn'
import { setupKeys, useResource } from '@/features/setup/hooks/useSetupData'
import { useSchoolScope } from '@/features/setup/hooks/useSchoolScope'
import { resourceService } from '@/features/setup/services/setupService'
import { Field, NativeSelect, TextInput } from '@/features/setup/components/fields'
import type { CustomFieldDefinition, CustomFieldEntity, CustomFieldType } from '@/features/setup/types'

const ENTITIES: Array<{ value: CustomFieldEntity; label: string; where: string }> = [
  { value: 'academicYear', label: 'Academic year', where: 'Academic year step' },
  { value: 'division', label: 'Division', where: 'School profile step' },
  { value: 'grade', label: 'Grade', where: 'Structure step' },
  { value: 'section', label: 'Section', where: 'Structure step' },
  { value: 'block', label: 'Campus block', where: 'Campus step' },
  { value: 'room', label: 'Room', where: 'Campus step' },
  { value: 'subject', label: 'Subject', where: 'Curriculum step' },
]

const TYPES: Array<{ value: CustomFieldType; label: string }> = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'boolean', label: 'Yes / No' },
  { value: 'select', label: 'Dropdown' },
  { value: 'multiselect', label: 'Multiple choice' },
]

type FieldForm = Omit<CustomFieldDefinition, 'id' | 'key'> & { id?: string; key?: string }

export default function CustomFieldsSettingsPage() {
  const { missingScope } = useSchoolScope()
  const qc = useQueryClient()
  const { data: fields = [], isLoading } = useResource<CustomFieldDefinition>('customFields', { sortBy: 'order', sortOrder: 'asc' })
  const [entity, setEntity] = useState<CustomFieldEntity>('academicYear')
  const [form, setForm] = useState<FieldForm | null>(null)
  const [deleting, setDeleting] = useState<CustomFieldDefinition | null>(null)
  const [busy, setBusy] = useState(false)

  const list = fields.filter((f) => f.entity === entity).sort((a, b) => a.order - b.order)

  const run = async (write: () => Promise<unknown>, message: string) => {
    setBusy(true)
    try {
      await write()
      toast.success(message)
      await qc.invalidateQueries({ queryKey: setupKeys.all })
      return true
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed')
      return false
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    if (!form) return
    const { id, key, ...rest } = form
    const data = {
      ...rest,
      options: ['select', 'multiselect'].includes(rest.type) ? rest.options.map((o) => o.trim()).filter(Boolean) : [],
    }
    const ok = id
      ? await run(() => resourceService.update('customFields', id, data), 'Field saved')
      : await run(() => resourceService.create('customFields', { ...data, ...(key ? { key } : {}) }), 'Field added')
    if (ok) setForm(null)
  }

  const move = (index: number, delta: number) => {
    const next = [...list]
    const t = index + delta
    if (t < 0 || t >= next.length) return
    ;[next[index], next[t]] = [next[t], next[index]]
    run(
      () => Promise.all(next.map((f, order) => (f.order === order ? null : resourceService.update('customFields', f.id, { order })))),
      'Order saved',
    )
  }

  if (missingScope) {
    return (
      <Card>
        <CardContent className="space-y-3 p-8 text-center">
          <p className="font-semibold">Choose a school</p>
          <Button asChild>
            <Link to="/super-admin/schools">Go to Schools</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }
  if (isLoading) return <PageLoader />

  const entityInfo = ENTITIES.find((e) => e.value === entity)!

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#D8E7F3]/80 bg-white/75 px-5 py-4 shadow-2xs backdrop-blur-sm">
        <h1 className="text-2xl font-bold tracking-tight text-[#071C3D]">Custom fields</h1>
        <p className="mt-1 text-sm text-[#4B6580]">Extra details your school wants to record, shown in setup and academic settings.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {ENTITIES.map((e) => (
            <button
              key={e.value}
              type="button"
              onClick={() => {
                setEntity(e.value)
                setForm(null)
              }}
              className={cn(
                'flex items-center justify-between whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition-colors',
                e.value === entity ? 'bg-[var(--color-primary)]/10 font-medium' : 'text-[var(--color-muted)] hover:bg-[var(--color-border)]/40',
              )}
            >
              {e.label}
              <span className="ml-2 text-xs text-[var(--color-muted)]">{fields.filter((f) => f.entity === e.value).length}</span>
            </button>
          ))}
        </nav>

        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{entityInfo.label} fields</h2>
                <p className="text-sm text-[var(--color-muted)]">Shown on the {entityInfo.where.toLowerCase()}.</p>
              </div>
              <Button
                onClick={() =>
                  setForm({ entity, label: '', type: 'text', options: [], required: false, order: list.length, active: true })
                }
              >
                <Plus className="mr-2 h-4 w-4" /> Add field
              </Button>
            </div>

            {list.length === 0 && !form && <p className="text-sm text-[var(--color-muted)]">No custom fields yet.</p>}

            <ul className="space-y-2">
              {list.map((f, i) => (
                <li key={f.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--color-border)] px-3 py-2">
                  <div className="flex flex-col">
                    <Button size="icon-sm" variant="ghost" className="h-5" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="h-5"
                      disabled={busy || i === list.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className={cn('min-w-0 flex-1', !f.active && 'opacity-50')}>
                    <p className="text-sm font-medium">
                      {f.label}
                      {f.required && <span className="ml-1 text-[var(--color-danger)]">*</span>}
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">
                      {TYPES.find((t) => t.value === f.type)?.label} · key: {f.key}
                      {f.options.length > 0 && ` · ${f.options.join(', ')}`}
                    </p>
                  </div>
                  <Switch
                    checked={f.active}
                    disabled={busy}
                    onCheckedChange={(active) =>
                      run(() => resourceService.update('customFields', f.id, { active }), active ? 'Field shown' : 'Field hidden')
                    }
                    aria-label="Active"
                  />
                  <Button size="icon-sm" variant="ghost" onClick={() => setForm({ ...f })} aria-label="Edit">
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button size="icon-sm" variant="ghost" className="text-[var(--color-danger)]" onClick={() => setDeleting(f)} aria-label="Delete">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>

            {form && (
              <div className="space-y-4 rounded-xl border border-[var(--color-primary)]/40 bg-[var(--color-primary)]/5 p-4">
                <div className="flex items-center justify-between">
                  <p className="font-medium">{form.id ? 'Edit field' : 'New field'}</p>
                  <Button size="icon-sm" variant="ghost" onClick={() => setForm(null)} aria-label="Close">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Label">
                    <TextInput value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} autoFocus />
                  </Field>
                  <Field label="Type">
                    <NativeSelect
                      value={form.type}
                      onChange={(e) => setForm({ ...form, type: e.target.value as CustomFieldType })}
                      options={TYPES}
                    />
                  </Field>
                  {['select', 'multiselect'].includes(form.type) && (
                    <Field label="Options" hint="Comma separated" className="md:col-span-2">
                      <TextInput
                        value={form.options.join(', ')}
                        onChange={(e) => setForm({ ...form, options: e.target.value.split(',').map((s) => s.trimStart()) })}
                      />
                    </Field>
                  )}
                  <div className="flex flex-wrap gap-6 md:col-span-2">
                    <Switch label="Required" checked={form.required} onCheckedChange={(required) => setForm({ ...form, required })} />
                    <Switch label="Active" checked={form.active} onCheckedChange={(active) => setForm({ ...form, active })} />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    isLoading={busy}
                    disabled={
                      !form.label.trim() || (['select', 'multiselect'].includes(form.type) && form.options.filter((o) => o.trim()).length === 0)
                    }
                    onClick={save}
                  >
                    <Save className="mr-2 h-4 w-4" /> Save field
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete field?"
        description={`Values already saved for "${deleting?.label}" are ignored from now on. Hide the field instead to keep them.`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={busy}
        onConfirm={async () => {
          if (deleting && (await run(() => resourceService.remove('customFields', deleting.id), 'Field deleted'))) setDeleting(null)
        }}
      />
    </div>
  )
}
