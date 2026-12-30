import { useMemo, useState } from 'react'
import { GripVertical, Plus, Trash2, UserPlus } from 'lucide-react'
import { Button, PageLoader } from '@/components/ui'
import { cn } from '@/utils/cn'
import { useCatalogList, useDivisions, useProfile, useStaffOptions } from '../hooks/useSetupData'
import { setupService } from '../services/setupService'
import { ChipToggleGroup, Field, NativeSelect, Panel, SectionErrorState, StaffSelect, StepIntro, TextInput } from '../components/fields'
import { CustomFieldsRenderer } from '../components/CustomFieldsRenderer'
import { QuickCreateStaffDialog } from '../components/QuickCreateStaffDialog'
import { useDraft, useSaveRunner, useSectionController } from '../components/sectionControllerHooks'
import { gradesForKind } from '../utils/divisionUtils'
import { isTemp, syncCollection, tempId } from '../utils/setupUtils'
import type { CatalogItem, Division, SchoolProfile } from '../types'

interface ProfileDraft {
  profile: SchoolProfile
  divisions: Division[]
}

const REQUIRED_SYLLABUSES = ['CBSE', 'ICSE', 'State', 'IGCSE', 'IBDP']

export function ProfileSection() {
  const profileQ = useProfile()
  const divisionsQ = useDivisions()
  const { data: staff = [] } = useStaffOptions()
  const kinds = useCatalogList('divisionKinds')
  const catalogSyllabuses = useCatalogList('syllabuses')
  const designations = useCatalogList('designations')

  const syllabusOptions = useMemo(() => {
    const merged = new Set([...REQUIRED_SYLLABUSES, ...catalogSyllabuses.map((s) => s.label)])
    return [...merged].map((label) => ({ value: label, label }))
  }, [catalogSyllabuses])

  const source = useMemo<ProfileDraft | undefined>(
    () =>
      profileQ.data && divisionsQ.data
        ? { profile: profileQ.data, divisions: [...divisionsQ.data].sort((a, b) => a.order - b.order) }
        : undefined,
    [profileQ.data, divisionsQ.data],
  )
  const { draft, setDraft, dirty, reload, discard } = useDraft(source, 'profile')
  const run = useSaveRunner(reload)

  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [customDivName, setCustomDivName] = useState('')
  const [quickStaffTarget, setQuickStaffTarget] = useState<'principal' | 'vicePrincipal' | null>(null)

  const duplicateDivisionNames = useMemo(() => {
    if (!draft) return new Set<string>()
    const counts = new Map<string, number>()
    draft.divisions.forEach((d) => {
      const k = d.name.trim().toLowerCase()
      if (k) counts.set(k, (counts.get(k) ?? 0) + 1)
    })
    return new Set([...counts.entries()].filter(([, c]) => c > 1).map(([k]) => k))
  }, [draft])

  useSectionController(
    () =>
      run(async () => {
        if (!draft || !source) return
        if (!draft.profile.name.trim()) {
          throw new Error('School name is required.')
        }
        if (duplicateDivisionNames.size > 0) {
          throw new Error('Division names must be unique. Please resolve duplicate division names.')
        }
        const p = draft.profile
        await setupService.updateProfile({
          name: p.name.trim(),
          principalId: p.principalId,
          vicePrincipalId: p.vicePrincipalId,
          ...(p.email !== undefined ? { email: p.email.trim() } : {}),
          ...(p.phone !== undefined ? { phone: p.phone.trim() } : {}),
          ...(p.address !== undefined ? { address: p.address.trim() } : {}),
          ...(p.country !== undefined ? { country: p.country.trim() } : {}),
          ...(p.state !== undefined ? { state: p.state.trim() } : {}),
          ...(p.city !== undefined ? { city: p.city.trim() } : {}),
        })
        const orderedDivisions = draft.divisions.map((d, i) => ({ ...d, order: i }))
        await syncCollection('divisions', source.divisions, orderedDivisions, (d) => ({
          id: d.id,
          kindId: d.kindId,
          kind: d.kind,
          name: d.name.trim(),
          code: d.code,
          syllabuses: d.syllabuses,
          seniorSpan: d.seniorSpan,
          leadership: d.leadership.map((m) => ({ ...m, id: isTemp(m.id) ? '' : m.id })),
          order: d.order,
          customFields: d.customFields ?? {},
        }))
      }, 'School profile saved'),
    dirty,
    draft,
    discard,
  )

  if (profileQ.isError || divisionsQ.isError) {
    return (
      <SectionErrorState
        title="Could not load school profile"
        error={profileQ.error ?? divisionsQ.error}
        isRetrying={profileQ.isFetching || divisionsQ.isFetching}
        onRetry={() => {
          void profileQ.refetch()
          void divisionsQ.refetch()
        }}
      />
    )
  }

  if (!draft) return <PageLoader />

  const setProfile = (patch: Partial<SchoolProfile>) =>
    setDraft((d) => ({ ...d, profile: { ...d.profile, ...patch } }))
  const patchDivision = (id: string, patch: Partial<Division>) =>
    setDraft((d) => ({ ...d, divisions: d.divisions.map((x) => (x.id === id ? { ...x, ...patch } : x)) }))

  const toggleKind = (kind: CatalogItem) => {
    const existing = draft.divisions.find((d) => d.kindId === kind.id)
    if (existing) {
      setDraft((d) => ({ ...d, divisions: d.divisions.filter((x) => x.id !== existing.id) }))
      return
    }
    const meta = (kind.meta ?? {}) as { kind?: string; gradesTo12?: string[] }
    setDraft((d) => ({
      ...d,
      divisions: [
        ...d.divisions,
        {
          id: tempId('div'),
          kindId: kind.id,
          kind: meta.kind ?? kind.label.toLowerCase(),
          name: kind.label,
          code: kind.code ?? kind.label.slice(0, 2).toUpperCase(),
          syllabuses: ['CBSE'],
          seniorSpan: meta.gradesTo12?.length ? 'to-12' : undefined,
          leadership: [],
          order: d.divisions.length,
          customFields: {},
        },
      ],
    }))
  }

  const addCustomDivision = () => {
    const name = customDivName.trim()
    if (!name) return
    if (draft.divisions.some((d) => d.name.trim().toLowerCase() === name.toLowerCase())) return
    const code = name
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 3) || 'DIV'
    setDraft((d) => ({
      ...d,
      divisions: [
        ...d.divisions,
        {
          id: tempId('div'),
          kindId: '',
          kind: 'custom',
          name,
          code,
          syllabuses: ['CBSE'],
          leadership: [],
          order: d.divisions.length,
          customFields: {},
        },
      ],
    }))
    setCustomDivName('')
  }

  const reorderDivision = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return
    setDraft((d) => {
      const list = [...d.divisions]
      const fromIdx = list.findIndex((x) => x.id === draggedId)
      const toIdx = list.findIndex((x) => x.id === targetId)
      if (fromIdx < 0 || toIdx < 0) return d
      const [moved] = list.splice(fromIdx, 1)
      list.splice(toIdx, 0, moved)
      return { ...d, divisions: list.map((x, idx) => ({ ...x, order: idx })) }
    })
    setDraggedId(null)
  }

  const savedIds = new Set(source?.divisions.map((d) => d.id))
  const removedSaved = source?.divisions.filter((d) => !draft.divisions.some((x) => x.id === d.id)) ?? []
  const customDivisions = draft.divisions.filter((d) => !kinds.some((k) => k.id === d.kindId))
  const customDup = Boolean(
    customDivName.trim() &&
      draft.divisions.some((d) => d.name.trim().toLowerCase() === customDivName.trim().toLowerCase()),
  )

  return (
    <div className="space-y-6">
      <StepIntro
        eyebrow="Step 1 · Welcome & Divisions"
        title="School profile & divisions"
        description="Configure school leadership, toggle or drag-and-drop divisions, and assign Indian (CBSE, ICSE, State) and International (IGCSE, IBDP) syllabuses per division."
      />

      <Panel title="School information & leadership">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="School name">
            <TextInput
              value={draft.profile.name}
              onChange={(e) => setProfile({ name: e.target.value })}
              placeholder="e.g. Vetriea Eduverse International School"
            />
          </Field>
          {(draft.profile.code || draft.profile.tenantName) && (
            <Field label="School code & organization">
              <div className="flex h-10 items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 text-sm">
                <span className="truncate text-[var(--color-muted)]">
                  {draft.profile.tenantName || 'School Code'}
                </span>
                {draft.profile.code && (
                  <span className="shrink-0 rounded-md border border-[#BCE0EC] bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#082B4C]">
                    {draft.profile.code}
                  </span>
                )}
              </div>
            </Field>
          )}
        </div>

        {(draft.profile.email !== undefined ||
          draft.profile.phone !== undefined ||
          draft.profile.address !== undefined) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {draft.profile.email !== undefined && (
              <Field label="Official email">
                <TextInput
                  type="email"
                  value={draft.profile.email ?? ''}
                  onChange={(e) => setProfile({ email: e.target.value })}
                  placeholder="admin@school.edu"
                />
              </Field>
            )}
            {draft.profile.phone !== undefined && (
              <Field label="Contact mobile">
                <TextInput
                  value={draft.profile.phone ?? ''}
                  onChange={(e) => setProfile({ phone: e.target.value })}
                  placeholder="+91 98765 43210"
                />
              </Field>
            )}
            {draft.profile.country !== undefined && (
              <Field label="Country / State / City">
                <TextInput
                  value={[draft.profile.city, draft.profile.state, draft.profile.country].filter(Boolean).join(', ')}
                  readOnly
                  className="bg-[var(--color-surface-subtle)] text-[var(--color-muted)]"
                />
              </Field>
            )}
            {draft.profile.address !== undefined && (
              <Field label="School address">
                <TextInput
                  value={draft.profile.address ?? ''}
                  onChange={(e) => setProfile({ address: e.target.value })}
                  placeholder="School campus address"
                />
              </Field>
            )}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--color-foreground)]">Principal</span>
              <button
                type="button"
                onClick={() => setQuickStaffTarget('principal')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-secondary)] hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" /> Quick-create
              </button>
            </div>
            <StaffSelect
              staff={staff.filter((s) => s.id !== draft.profile.vicePrincipalId)}
              value={draft.profile.principalId}
              onChange={(principalId) => setProfile({ principalId })}
              placeholder="Select principal"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--color-foreground)]">
                Vice Principal / Deputy Principal Academic
              </span>
              <button
                type="button"
                onClick={() => setQuickStaffTarget('vicePrincipal')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-secondary)] hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" /> Quick-create
              </button>
            </div>
            <StaffSelect
              staff={staff.filter((s) => s.id !== draft.profile.principalId)}
              value={draft.profile.vicePrincipalId}
              onChange={(vicePrincipalId) => setProfile({ vicePrincipalId })}
              placeholder="None"
            />
          </div>
        </div>
        {!staff.length && (
          <p className="text-xs text-[var(--color-warning)]">
            No staff records found yet. Use &ldquo;Quick-create&rdquo; above or add staff in HR Manager.
          </p>
        )}
      </Panel>

      <Panel
        title="School divisions"
        description="Toggle standard divisions or create custom divisions, then drag cards to reorder them. A school can run multiple syllabuses across divisions."
      >
        <div className="flex flex-wrap items-center gap-2">
          {kinds.map((kind) => {
            const active = draft.divisions.some((d) => d.kindId === kind.id)
            return (
              <Button
                key={kind.id}
                size="sm"
                variant={active ? 'default' : 'outline'}
                onClick={() => toggleKind(kind)}
              >
                {active ? '✓ ' : '+ '}
                {kind.label}
              </Button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-end gap-2 pt-1">
          <Field label="Add custom division" className="w-64" hint={customDup ? 'Division name already exists.' : undefined}>
            <TextInput
              value={customDivName}
              onChange={(e) => setCustomDivName(e.target.value)}
              placeholder="e.g. Foundation Wing"
            />
          </Field>
          <Button size="sm" variant="outline" disabled={!customDivName.trim() || customDup} onClick={addCustomDivision}>
            <Plus className="mr-1 h-4 w-4" /> Add Division
          </Button>
        </div>

        {duplicateDivisionNames.size > 0 && (
          <p className="rounded-lg border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-3 py-2 text-xs text-[var(--color-danger)]">
            Duplicate division names detected ({[...duplicateDivisionNames].join(', ')}). Each division must have a unique name.
          </p>
        )}

        <div className="space-y-3">
          {draft.divisions.map((selected) => {
            const kind = kinds.find((k) => k.id === selected.kindId)
            const hasSpan = Boolean(((kind?.meta ?? {}) as { gradesTo12?: string[] }).gradesTo12?.length)
            const isDup = duplicateDivisionNames.has(selected.name.trim().toLowerCase())
            const isCustom = customDivisions.some((c) => c.id === selected.id)
            return (
              <div
                key={selected.id}
                draggable
                onDragStart={() => setDraggedId(selected.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => reorderDivision(selected.id)}
                className={cn(
                  'rounded-2xl border bg-[var(--color-card)] p-4 shadow-sm space-y-4 transition-colors',
                  isDup
                    ? 'border-[var(--color-danger)]'
                    : draggedId === selected.id
                      ? 'border-[var(--color-primary)] opacity-75'
                      : 'border-[var(--color-primary)]/40',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="cursor-grab text-[var(--color-muted)] hover:text-[var(--color-foreground)]" title="Drag to reorder">
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold">{selected.name || 'Untitled division'}</p>
                      <p className="text-xs text-[var(--color-muted)]">
                        {kind ? gradesForKind(kind, selected.seniorSpan).join(', ') : 'Custom division'}
                        {!savedIds.has(selected.id) && ' · New'}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setDraft((d) => ({ ...d, divisions: d.divisions.filter((x) => x.id !== selected.id) }))
                    }
                  >
                    <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                    {isCustom ? ' Remove' : ' Disable'}
                  </Button>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Division name" hint={isDup ? 'Duplicate division name.' : undefined}>
                    <TextInput
                      value={selected.name}
                      onChange={(e) => patchDivision(selected.id, { name: e.target.value })}
                    />
                  </Field>
                  <Field label="Code">
                    <TextInput
                      value={selected.code}
                      onChange={(e) => patchDivision(selected.id, { code: e.target.value.toUpperCase() })}
                    />
                  </Field>
                  {hasSpan && (
                    <Field label="Year groups">
                      <NativeSelect
                        value={selected.seniorSpan ?? 'to-12'}
                        onChange={(e) => patchDivision(selected.id, { seniorSpan: e.target.value as 'to-10' | 'to-12' })}
                        options={[
                          { value: 'to-10', label: gradesForKind(kind, 'to-10').join(' – ') || 'Short span' },
                          { value: 'to-12', label: gradesForKind(kind, 'to-12').join(' – ') || 'Full span' },
                        ]}
                      />
                    </Field>
                  )}
                </div>

                <Field label="Academic syllabuses (select one or more)">
                  <ChipToggleGroup
                    minOne
                    options={syllabusOptions}
                    selected={selected.syllabuses}
                    onChange={(next) => patchDivision(selected.id, { syllabuses: next })}
                  />
                </Field>

                <div className="rounded-xl border border-[var(--color-border)] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">Division leadership team</p>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        patchDivision(selected.id, {
                          leadership: [
                            ...selected.leadership,
                            { id: tempId('lead'), staffId: '', designation: designations[0]?.label ?? 'Head of Section' },
                          ],
                        })
                      }
                    >
                      <Plus className="h-4 w-4" /> Member
                    </Button>
                  </div>
                  {selected.leadership.length === 0 && (
                    <p className="text-xs text-[var(--color-muted)]">
                      No members yet. Add a head of section, coordinator, or supervisor.
                    </p>
                  )}
                  {selected.leadership.map((m) => (
                    <div key={m.id} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                      <Field label="Member">
                        <StaffSelect
                          staff={staff}
                          value={m.staffId}
                          placeholder="Select staff"
                          onChange={(staffId) =>
                            patchDivision(selected.id, {
                              leadership: selected.leadership.map((x) => (x.id === m.id ? { ...x, staffId } : x)),
                            })
                          }
                        />
                      </Field>
                      <Field label="Designation">
                        <NativeSelect
                          value={m.designation}
                          onChange={(e) =>
                            patchDivision(selected.id, {
                              leadership: selected.leadership.map((x) =>
                                x.id === m.id ? { ...x, designation: e.target.value } : x,
                              ),
                            })
                          }
                          options={designations.map((d) => ({ value: d.label, label: d.label }))}
                        />
                      </Field>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Remove member"
                        onClick={() =>
                          patchDivision(selected.id, { leadership: selected.leadership.filter((x) => x.id !== m.id) })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                      </Button>
                    </div>
                  ))}
                </div>

                <CustomFieldsRenderer
                  entity="division"
                  values={selected.customFields}
                  onChange={(customFields) => patchDivision(selected.id, { customFields })}
                />
              </div>
            )
          })}
        </div>

        {draft.divisions.length === 0 && (
          <p className="text-sm text-[var(--color-muted)]">No divisions included yet. Click a division pill above to enable it.</p>
        )}
      </Panel>

      {removedSaved.length > 0 && (
        <p className="rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/5 p-3 text-sm text-[var(--color-danger)]">
          Saving will remove {removedSaved.map((d) => d.name).join(', ')} together with their subjects and workload rows.
          Their grades will be archived.
        </p>
      )}

      <QuickCreateStaffDialog
        open={quickStaffTarget !== null}
        onOpenChange={(open) => !open && setQuickStaffTarget(null)}
        defaultDesignation={quickStaffTarget === 'principal' ? 'Principal' : 'Vice Principal Academic'}
        defaultDepartment="Administration"
        onCreated={(id) => {
          if (quickStaffTarget === 'principal') setProfile({ principalId: id })
          if (quickStaffTarget === 'vicePrincipal') setProfile({ vicePrincipalId: id })
        }}
      />
    </div>
  )
}
