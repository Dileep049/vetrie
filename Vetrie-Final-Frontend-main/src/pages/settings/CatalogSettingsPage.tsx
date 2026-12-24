import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { Button, Card, CardContent, ConfirmDialog, PageLoader, Switch } from '@/components/ui'
import { cn } from '@/utils/cn'
import { useCatalog, useCatalogMutations } from '@/features/setup/hooks/useSetupData'
import { useSchoolScope } from '@/features/setup/hooks/useSchoolScope'
import { NativeSelect, TextInput } from '@/features/setup/components/fields'
import { isTemp, tempId } from '@/features/setup/utils/setupUtils'
import { CATALOG_LIST_KEYS, CATALOG_PRESETS, type CatalogItem, type CatalogListKey, type SchoolCatalog } from '@/features/setup/types'
import { DESIGNATION_CATEGORIES, DESIGNATION_RBAC_ROLES } from '@/features/setup/constants/designations'

const LIST_INFO: Record<CatalogListKey, { label: string; description: string; hasCode?: boolean }> = {
  syllabuses: { label: 'Syllabuses', description: 'Boards offered by a division.' },
  previousBoards: { label: 'Previous school boards', description: 'Boards / affiliations selectable for previous school.' },
  divisionKinds: { label: 'Division types', description: 'Divisions a school can run and the grades each one seeds.', hasCode: true },
  departmentPresets: { label: 'Departments', description: 'Suggested academic departments.' },
  designations: { label: 'Staff designations', description: 'Standard & international school designations with category and default RBAC permission role.', hasCode: true },
  headTitles: { label: 'Head titles', description: 'Titles for the lower-school head.' },
  roomKinds: { label: 'Room kinds', description: 'Room categories used across the campus.', hasCode: true },
  specialRoomPresets: { label: 'Special rooms', description: 'Quick-add rooms on the campus step.' },
  blockNamePresets: { label: 'Block names', description: 'Suggested names for campus blocks.' },
  subjectTemplates: { label: 'Subject templates', description: 'Quick-add subjects with their department and weekly lessons.', hasCode: true },
  paperTemplates: { label: 'Paper templates', description: 'Exam paper sets attachable to subjects.', hasCode: true },
}

const DIVISION_KINDS = ['pre-primary', 'primary', 'middle', 'senior'].map((v) => ({ value: v, label: v }))

type Meta = Record<string, unknown>
const splitList = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean)

function MetaEditor({
  listKey,
  meta,
  onChange,
  catalog,
}: {
  listKey: CatalogListKey
  meta: Meta
  onChange: (meta: Meta) => void
  catalog: SchoolCatalog
}) {
  const set = (k: string, v: unknown) => onChange({ ...meta, [k]: v })

  if (listKey === 'divisionKinds') {
    return (
      <div className="grid gap-2 md:grid-cols-3">
        <NativeSelect value={String(meta.kind ?? '')} onChange={(e) => set('kind', e.target.value)} placeholder="Kind" options={DIVISION_KINDS} />
        <TextInput
          placeholder="Grades (comma separated)"
          defaultValue={((meta.grades as string[]) ?? []).join(', ')}
          onBlur={(e) => set('grades', splitList(e.target.value))}
        />
        <TextInput
          placeholder="Grades up to 12 (optional)"
          defaultValue={((meta.gradesTo12 as string[]) ?? []).join(', ')}
          onBlur={(e) => set('gradesTo12', splitList(e.target.value))}
        />
      </div>
    )
  }
  if (listKey === 'specialRoomPresets') {
    return (
      <NativeSelect
        value={String(meta.kind ?? '')}
        onChange={(e) => set('kind', e.target.value)}
        placeholder="Room kind"
        options={catalog.roomKinds.map((k) => ({ value: k.code ?? k.label, label: k.label }))}
      />
    )
  }
  if (listKey === 'subjectTemplates') {
    return (
      <div className="grid gap-2 md:grid-cols-2">
        <NativeSelect
          value={String(meta.department ?? '')}
          onChange={(e) => set('department', e.target.value)}
          placeholder="No department"
          options={catalog.departmentPresets.map((d) => ({ value: d.label, label: d.label }))}
        />
        <TextInput
          type="number"
          min={0}
          placeholder="Lessons / week"
          value={String(meta.lessonsPerWeek ?? '')}
          onChange={(e) => set('lessonsPerWeek', Number(e.target.value) || 0)}
        />
      </div>
    )
  }
  if (listKey === 'designations') {
    return (
      <div className="grid gap-2 md:grid-cols-3">
        <NativeSelect
          value={String(meta.category ?? '')}
          onChange={(e) => set('category', e.target.value)}
          placeholder="Category"
          options={DESIGNATION_CATEGORIES.map((c) => ({ value: c, label: c }))}
        />
        <NativeSelect
          value={String(meta.defaultRole ?? '')}
          onChange={(e) => set('defaultRole', e.target.value)}
          placeholder="Default RBAC role"
          options={DESIGNATION_RBAC_ROLES}
        />
        <NativeSelect
          value={String(meta.staffCategory ?? '')}
          onChange={(e) => set('staffCategory', e.target.value)}
          placeholder="Staff category"
          options={[
            { value: 'academic', label: 'Academic' },
            { value: 'non_academic', label: 'Non-academic' },
          ]}
        />
      </div>
    )
  }
  if (listKey === 'paperTemplates') {
    const papers = (meta.papers as Array<{ code: string; name: string }>) ?? []
    return (
      <textarea
        className="min-h-20 w-full rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] px-3 py-2 text-sm"
        placeholder={'One paper per line: CODE | Name'}
        defaultValue={papers.map((p) => `${p.code} | ${p.name}`).join('\n')}
        onBlur={(e) =>
          set(
            'papers',
            e.target.value
              .split('\n')
              .map((line) => line.split('|').map((s) => s.trim()))
              .filter(([code, name]) => code || name)
              .map(([code, name]) => ({ code: code ?? '', name: name ?? code ?? '' })),
          )
        }
      />
    )
  }
  return null
}

function ListEditor({ listKey, catalog }: { listKey: CatalogListKey; catalog: SchoolCatalog }) {
  const { updateList } = useCatalogMutations()
  const source = [...(catalog[listKey] ?? [])].sort((a, b) => a.order - b.order)
  const [items, setItems] = useState<CatalogItem[]>(source)
  const info = LIST_INFO[listKey]
  const hasMeta = ['divisionKinds', 'designations', 'specialRoomPresets', 'subjectTemplates', 'paperTemplates'].includes(listKey)
  const dirty = JSON.stringify(items) !== JSON.stringify(source)

  const patch = (id: string, change: Partial<CatalogItem>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...change } : i)))
  const move = (index: number, delta: number) =>
    setItems((list) => {
      const next = [...list]
      const t = index + delta
      if (t < 0 || t >= next.length) return list
      ;[next[index], next[t]] = [next[t], next[index]]
      return next
    })

  const save = () =>
    updateList.mutate({
      key: listKey,
      items: items.map((i, order) => ({ ...i, id: isTemp(i.id) ? undefined : i.id, order })),
    })

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div>
          <h2 className="text-lg font-semibold">{info.label}</h2>
          <p className="text-sm text-[var(--color-muted)]">{info.description} Inactive items stay hidden from pickers but keep existing data intact.</p>
        </div>

        <ul className="space-y-2">
          {items.map((item, i) => (
            <li key={item.id} className="space-y-2 rounded-xl border border-[var(--color-border)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-col">
                  <Button size="icon-sm" variant="ghost" className="h-5" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="h-5"
                    disabled={i === items.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <TextInput
                  className="min-w-40 flex-1"
                  value={item.label}
                  placeholder="Label"
                  onChange={(e) => patch(item.id, { label: e.target.value })}
                />
                {info.hasCode && (
                  <TextInput
                    className="w-32"
                    value={item.code ?? ''}
                    placeholder="Code"
                    onChange={(e) => patch(item.id, { code: e.target.value })}
                  />
                )}
                <Switch checked={item.active} onCheckedChange={(v) => patch(item.id, { active: v })} aria-label="Active" />
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="text-[var(--color-danger)]"
                  onClick={() => setItems((list) => list.filter((x) => x.id !== item.id))}
                  aria-label="Remove"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              {hasMeta && (
                <MetaEditor listKey={listKey} meta={item.meta ?? {}} catalog={catalog} onChange={(meta) => patch(item.id, { meta })} />
              )}
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap justify-between gap-2">
          <Button
            variant="outline"
            onClick={() =>
              setItems((list) => [
                ...list,
                {
                  id: tempId(listKey.slice(0, 3)),
                  label: '',
                  active: true,
                  order: list.length,
                  meta:
                    listKey === 'designations'
                      ? { category: 'Teaching & Specialists', defaultRole: 'teacher', staffCategory: 'academic' }
                      : {},
                },
              ])
            }
          >
            <Plus className="mr-2 h-4 w-4" /> Add item
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" disabled={!dirty} onClick={() => setItems(source)}>
              Discard
            </Button>
            <Button disabled={!dirty || items.some((i) => !i.label.trim())} isLoading={updateList.isPending} onClick={save}>
              <Save className="mr-2 h-4 w-4" /> Save list
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export default function CatalogSettingsPage() {
  const { missingScope, scope } = useSchoolScope()
  const { data: catalog, isLoading } = useCatalog()
  const { reset } = useCatalogMutations()
  const [active, setActive] = useState<CatalogListKey>('divisionKinds')
  const [preset, setPreset] = useState('')
  const [confirm, setConfirm] = useState<'list' | 'all' | null>(null)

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
  if (isLoading || !catalog) return <PageLoader />
  const chosenPreset = preset || catalog.preset || 'default'

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] px-5 py-4 shadow-[var(--shadow-sm)]">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-[image:var(--color-brand-gradient)]" />
        <div className="pl-1">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)]">Master lists</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">The options offered throughout school setup, owned by this school.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect className="w-56" value={chosenPreset} onChange={(e) => setPreset(e.target.value)} options={CATALOG_PRESETS} />
          <Button variant="outline" onClick={() => setConfirm('list')}>
            <RotateCcw className="mr-2 h-4 w-4" /> Reset this list
          </Button>
          <Button variant="outline" onClick={() => setConfirm('all')}>
            Reset all
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {CATALOG_LIST_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setActive(key)}
              className={cn(
                'flex cursor-pointer items-center justify-between whitespace-nowrap rounded-xl px-3.5 py-2 text-left text-sm font-medium transition-all',
                key === active
                  ? 'bg-[image:var(--color-brand-gradient-r)] text-white shadow-sm font-semibold'
                  : 'text-[var(--color-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-foreground)]',
              )}
            >
              {LIST_INFO[key].label}
              <span className={cn('ml-2 text-xs', key === active ? 'text-white/80' : 'text-[var(--color-muted)]')}>
                {catalog[key].filter((i) => i.active).length}
              </span>
            </button>
          ))}
        </nav>
        <ListEditor key={`${scope?.schoolId ?? 'self'}-${active}-${catalog.updatedAt ?? ''}`} listKey={active} catalog={catalog} />
      </div>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={() => setConfirm(null)}
        title={confirm === 'all' ? 'Reset every list?' : `Reset ${LIST_INFO[active].label}?`}
        description="Items are replaced with the selected preset's defaults. Records already created (divisions, subjects, rooms) are not changed."
        confirmLabel="Reset"
        variant="destructive"
        isLoading={reset.isPending}
        onConfirm={() =>
          reset.mutate(
            { preset: chosenPreset, keys: confirm === 'all' ? undefined : [active] },
            { onSuccess: () => setConfirm(null) },
          )
        }
      />
    </div>
  )
}
