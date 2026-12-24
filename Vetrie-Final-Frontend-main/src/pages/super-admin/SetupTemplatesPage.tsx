import { useState } from 'react'
import { Plus, Save, Star, Trash2 } from 'lucide-react'
import { Button, Card, CardContent, ConfirmDialog, PageLoader, Switch } from '@/components/ui'
import { cn } from '@/utils/cn'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { useAllTenants } from '@/features/super-admin/hooks/useSuperAdmin'
import { useSetupTemplateMutations, useSetupTemplates } from '@/features/setup/hooks/useSetupData'
import { Field, NativeSelect, TextInput, inputClass } from '@/features/setup/components/fields'
import { StepConfigEditor } from '@/features/setup/components/StepConfigEditor'
import { completeSteps, stepConfigProblems } from '@/features/setup/utils/stepConfig'
import { CATALOG_PRESETS, type SetupStepConfig, type SetupTemplate } from '@/features/setup/types'

interface TemplateForm {
  id?: string
  name: string
  description: string
  tenantId: string
  catalogPreset: string
  isDefault: boolean
  steps: SetupStepConfig[]
}

const emptyForm = (): TemplateForm => ({
  name: '',
  description: '',
  tenantId: '',
  catalogPreset: 'default',
  isDefault: false,
  steps: completeSteps([]),
})

const toForm = (t: SetupTemplate): TemplateForm => ({
  id: t.id,
  name: t.name,
  description: t.description ?? '',
  tenantId: t.tenantId ?? '',
  catalogPreset: t.catalogPreset,
  isDefault: t.isDefault,
  steps: completeSteps(t.steps),
})

export default function SetupTemplatesPage() {
  const { data: templates = [], isLoading } = useSetupTemplates()
  const { data: tenants = [] } = useAllTenants()
  const { create, update, remove } = useSetupTemplateMutations()
  const [form, setForm] = useState<TemplateForm | null>(null)
  const [deleting, setDeleting] = useState<SetupTemplate | null>(null)

  const tenantName = (id?: string) => (id ? (tenants.find((t) => t.id === id)?.name ?? id) : 'All tenants')
  const problems = form ? stepConfigProblems(completeSteps(form.steps)) : []
  const saving = create.isPending || update.isPending

  const save = () => {
    if (!form) return
    const { id, ...rest } = form
    const data = { ...rest, steps: completeSteps(rest.steps) }
    if (id) update.mutate({ id, data })
    else create.mutate(data, { onSuccess: (t) => setForm(toForm(t)) })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Setup templates"
        description="Choose which setup steps a school goes through, in what order, and which are optional."
        actions={
          <Button onClick={() => setForm(emptyForm())}>
            <Plus className="mr-2 h-4 w-4" /> New template
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card>
          <CardContent className="space-y-2 p-4">
            {isLoading && <PageLoader />}
            {!isLoading && templates.length === 0 && (
              <p className="text-sm text-[var(--color-muted)]">No templates yet. Schools use the standard steps until you add one.</p>
            )}
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setForm(toForm(t))}
                className={cn(
                  'w-full rounded-xl border p-3 text-left transition-colors',
                  form?.id === t.id
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                    : 'border-[var(--color-border)] hover:border-[var(--color-primary)]',
                )}
              >
                <p className="flex items-center gap-2 font-medium">
                  {t.name}
                  {t.isDefault && <Star className="h-3.5 w-3.5 fill-current text-[var(--color-warning)]" />}
                </p>
                <p className="text-xs text-[var(--color-muted)]">
                  {tenantName(t.tenantId)} · {t.steps.filter((s) => s.enabled).length} steps
                </p>
              </button>
            ))}
          </CardContent>
        </Card>

        {form ? (
          <Card>
            <CardContent className="space-y-5 p-6">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Name">
                  <TextInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </Field>
                <Field label="Applies to">
                  <NativeSelect
                    value={form.tenantId}
                    onChange={(e) => setForm({ ...form, tenantId: e.target.value })}
                    placeholder="All tenants"
                    options={tenants.map((t) => ({ value: t.id, label: t.name }))}
                  />
                </Field>
                <Field label="Description" className="md:col-span-2">
                  <textarea
                    className={cn(inputClass, 'h-20 py-2')}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </Field>
                <Field label="Starting master lists" hint="Seeds each school's editable catalog when setup starts.">
                  <NativeSelect
                    value={form.catalogPreset}
                    onChange={(e) => setForm({ ...form, catalogPreset: e.target.value })}
                    options={CATALOG_PRESETS}
                  />
                </Field>
                <div className="flex items-end pb-2">
                  <Switch
                    label="Default template for this scope"
                    checked={form.isDefault}
                    onCheckedChange={(v) => setForm({ ...form, isDefault: v })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium">Steps</p>
                <StepConfigEditor steps={form.steps} onChange={(steps) => setForm({ ...form, steps })} />
              </div>

              <div className="flex flex-wrap justify-between gap-2">
                {form.id ? (
                  <Button
                    variant="outline"
                    className="text-[var(--color-danger)]"
                    onClick={() => setDeleting(templates.find((t) => t.id === form.id) ?? null)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </Button>
                ) : (
                  <span />
                )}
                <Button isLoading={saving} disabled={!form.name.trim() || problems.length > 0} onClick={save}>
                  <Save className="mr-2 h-4 w-4" /> Save template
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-10 text-center text-sm text-[var(--color-muted)]">
              Select a template to edit, or create a new one.
            </CardContent>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete template?"
        description={`Schools already using "${deleting?.name}" fall back to the default template.`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              setDeleting(null)
              setForm(null)
            },
          })
        }
      />
    </div>
  )
}
