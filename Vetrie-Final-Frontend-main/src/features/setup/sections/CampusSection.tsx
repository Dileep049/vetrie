import { useMemo } from 'react'
import { Building2, FlaskConical, Plus, Trash2 } from 'lucide-react'
import { Button, PageLoader } from '@/components/ui'
import { useBlocks, useCatalogList, useDivisions, useGrades, useRooms } from '../hooks/useSetupData'
import { Field, NativeSelect, Panel, PrerequisiteNotice, SectionErrorState, Stat, StepIntro, TextInput } from '../components/fields'
import { CustomFieldsRenderer } from '../components/CustomFieldsRenderer'
import { useDraft, useSaveRunner, useSectionController } from '../components/sectionControllerHooks'
import { floorLabel, isTemp, roomNumber, syncCollection, tempId } from '../utils/setupUtils'
import type { Building, CampusBlock, Room } from '../types'

interface CampusDraft {
  blocks: CampusBlock[]
  rooms: Room[]
}

const DEFAULT_RESOURCES = [
  { code: 'MATH-LAB', label: 'Math Lab', kind: 'lab' },
  { code: 'PHY-LAB', label: 'Physics Lab', kind: 'lab' },
  { code: 'CHEM-LAB', label: 'Chemistry Lab', kind: 'lab' },
  { code: 'BIO-LAB', label: 'Biology Lab', kind: 'lab' },
  { code: 'SWIM-POOL', label: 'Swimming Pool', kind: 'sports' },
  { code: 'ICT-LAB', label: 'ICT Lab', kind: 'ict' },
  { code: 'LIB-MAIN', label: 'Library', kind: 'library' },
]

/** Embedded building/floor ids are stored as-is, so they must not use the temp prefix. */
const localId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`

function newBuilding(name = 'Main Building'): Building {
  return { id: localId('bld'), name, floors: [{ id: localId('flr'), name: floorLabel(0), level: 0 }] }
}

export function CampusSection() {
  const blocksQ = useBlocks()
  const roomsQ = useRooms()
  const { data: divisions = [] } = useDivisions()
  const { data: grades = [] } = useGrades()
  const roomKinds = useCatalogList('roomKinds')
  const specialPresets = useCatalogList('specialRoomPresets')
  const blockPresets = useCatalogList('blockNamePresets')

  const source = useMemo<CampusDraft | undefined>(
    () => (blocksQ.data && roomsQ.data ? { blocks: blocksQ.data, rooms: roomsQ.data } : undefined),
    [blocksQ.data, roomsQ.data],
  )
  const { draft, setDraft, dirty, reload, discard } = useDraft(source, 'campus')
  const run = useSaveRunner(reload)

  const duplicateResourceCodes = useMemo(() => {
    if (!draft) return new Set<string>()
    const counts = new Map<string, number>()
    draft.rooms.forEach((r) => {
      const code = (r.code || (r.isSpecial ? r.number : '')).trim().toUpperCase()
      if (code) counts.set(code, (counts.get(code) ?? 0) + 1)
    })
    return new Set([...counts.entries()].filter(([, c]) => c > 1).map(([k]) => k))
  }, [draft])

  useSectionController(
    () =>
      run(async () => {
        if (!draft || !source) return
        if (duplicateResourceCodes.size > 0) {
          throw new Error(`Duplicate resource/room codes: ${[...duplicateResourceCodes].join(', ')}`)
        }
        const blockIds = await syncCollection('blocks', source.blocks, draft.blocks, (b) => ({
          id: b.id,
          name: b.name,
          divisionId: b.divisionId,
          buildings: b.buildings,
          customFields: b.customFields ?? {},
        }))
        const keptBlocks = new Set(draft.blocks.map((b) => b.id))
        const savedRooms = source.rooms.filter((r) => keptBlocks.has(r.blockId))
        const rooms = draft.rooms
          .filter((r) => keptBlocks.has(r.blockId))
          .map((r) => ({ ...r, blockId: blockIds.get(r.blockId) ?? r.blockId }))
        await syncCollection('rooms', savedRooms, rooms, (r) => ({
          id: r.id,
          number: r.number,
          code: (r.code ?? (r.isSpecial ? r.number : '')).toUpperCase(),
          name: r.name ?? '',
          kind: r.kind,
          blockId: r.blockId,
          buildingId: r.buildingId ?? '',
          floorId: r.floorId ?? '',
          gradeId: r.kind === 'classroom' ? r.gradeId ?? '' : '',
          sectionId: r.kind === 'classroom' ? r.sectionId ?? '' : '',
          capacity: r.capacity,
          isSpecial: r.isSpecial,
          customFields: r.customFields ?? {},
        }))
      }, 'Campus & additional resources saved'),
    dirty,
    draft,
    discard,
  )

  const stats = useMemo(() => {
    if (!draft) return null
    const buildings = draft.blocks.reduce((n, b) => n + b.buildings.length, 0)
    const floors = draft.blocks.reduce((n, b) => n + b.buildings.reduce((m, x) => m + x.floors.length, 0), 0)
    const classrooms = draft.rooms.filter((r) => r.kind === 'classroom' && !r.isSpecial).length
    const special = draft.rooms.filter((r) => r.isSpecial).length
    return { buildings, floors, classrooms, special }
  }, [draft])

  const resourceChoices = useMemo(() => {
    const map = new Map<string, { code: string; label: string; kind: string }>()
    DEFAULT_RESOURCES.forEach((r) => map.set(r.code, r))
    specialPresets.forEach((p) => {
      const code = (p.code || p.label.replace(/\s+/g, '-')).toUpperCase()
      if (!map.has(code)) {
        map.set(code, {
          code,
          label: p.label,
          kind: String((p.meta as { kind?: string } | undefined)?.kind ?? 'other'),
        })
      }
    })
    return [...map.values()]
  }, [specialPresets])

  if (blocksQ.isError || roomsQ.isError) {
    return (
      <SectionErrorState
        title="Could not load campus & rooms"
        error={blocksQ.error ?? roomsQ.error}
        isRetrying={blocksQ.isFetching || roomsQ.isFetching}
        onRetry={() => {
          void blocksQ.refetch()
          void roomsQ.refetch()
        }}
      />
    )
  }

  if (!draft || !stats) return <PageLoader />

  const patchBlock = (id: string, p: Partial<CampusBlock>) =>
    setDraft((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? { ...b, ...p } : b)) }))
  const patchRoom = (id: string, p: Partial<Room>) =>
    setDraft((d) => ({ ...d, rooms: d.rooms.map((r) => (r.id === id ? { ...r, ...p } : r)) }))
  const addRoom = (room: Omit<Room, 'id'>) => setDraft((d) => ({ ...d, rooms: [...d.rooms, { ...room, id: tempId('room') }] }))

  const addBlock = (name: string) =>
    setDraft((d) => ({
      ...d,
      blocks: [...d.blocks, { id: tempId('blk'), name, divisionId: '', buildings: [newBuilding()], customFields: {} }],
    }))

  const addRoomsForGrade = (block: CampusBlock, gradeId: string) => {
    const grade = grades.find((g) => g.id === gradeId)
    const building = block.buildings[0]
    const floor = building?.floors[0]
    if (!grade) return
    const existing = draft.rooms.filter((r) => r.blockId === block.id)
    let seq = existing.length
    const fresh = grade.sections
      .filter((s) => !existing.some((r) => r.sectionId === s.id))
      .map((s) => {
        seq += 1
        const num = roomNumber(block.name, floor?.level ?? 0, seq)
        return {
          id: tempId('room'),
          number: num,
          code: `RM-${s.name}`,
          kind: 'classroom',
          blockId: block.id,
          buildingId: building?.id,
          floorId: floor?.id,
          gradeId: grade.id,
          sectionId: s.id,
          capacity: s.capacity,
          isSpecial: false,
        } satisfies Room
      })
    setDraft((d) => ({ ...d, rooms: [...d.rooms, ...fresh] }))
  }

  const addResourcePreset = (code: string, label: string, kind: string) => {
    let targetBlock = draft.blocks[0]
    if (!targetBlock) {
      const created: CampusBlock = { id: tempId('blk'), name: 'Main Block', divisionId: '', buildings: [newBuilding()], customFields: {} }
      setDraft((d) => ({
        blocks: [...d.blocks, created],
        rooms: [
          ...d.rooms,
          {
            id: tempId('room'),
            number: code,
            code,
            name: label,
            kind,
            blockId: created.id,
            buildingId: created.buildings[0]?.id,
            floorId: created.buildings[0]?.floors[0]?.id,
            isSpecial: true,
          },
        ],
      }))
      return
    }
    addRoom({
      number: code,
      code,
      name: label,
      kind,
      blockId: targetBlock.id,
      buildingId: targetBlock.buildings[0]?.id,
      floorId: targetBlock.buildings[0]?.floors[0]?.id,
      isSpecial: true,
    })
  }

  const kindOptions = roomKinds.map((k) => ({ value: k.code ?? k.label, label: k.label }))
  const divisionOptions = divisions.map((d) => ({ value: d.id, label: d.name }))
  const additionalResources = draft.rooms.filter((r) => r.isSpecial)

  return (
    <div className="space-y-6">
      <StepIntro
        eyebrow="Step 4 · Campus & Resources"
        title="Campus, classrooms & additional resources"
        description="Define classroom numbers/codes for timetable views and register shared additional resources (e.g. MATH-LAB, PHY-LAB, SWIM-POOL) with unique codes for staff workload and scheduling."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="Blocks" value={draft.blocks.length} />
        <Stat label="Buildings" value={stats.buildings} />
        <Stat label="Floors" value={stats.floors} />
        <Stat label="Classrooms" value={stats.classrooms} />
        <Stat label="Additional Resources" value={stats.special} />
      </div>

      {grades.length === 0 && (
        <PrerequisiteNotice
          title="No grades or sections saved yet"
          description="You can define blocks and additional resources now, or set up grades and sections in Step 3 first to auto-link classrooms."
          stepId="structure"
          actionLabel="Go to Step 3: Structure"
        />
      )}

      {duplicateResourceCodes.size > 0 && (
        <p className="rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 p-3 text-xs font-medium text-[var(--color-danger)]">
          Unique code required: duplicate code(s) detected ({[...duplicateResourceCodes].join(', ')}).
        </p>
      )}

      {/* Additional Resources Summary & Quick Add */}
      <Panel
        title="Additional Resources (Shared Facilities)"
        description="Assign unique identifying codes (e.g. MATH-LAB, PHY-LAB, SWIM-POOL) referenced in Staff Workload & Timetable scheduling."
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              addResourcePreset(`RES-${additionalResources.length + 1}`, 'New Resource', 'other')
            }
          >
            <Plus className="h-4 w-4 mr-1" /> Custom Resource
          </Button>
        }
      >
        <div className="flex flex-wrap gap-2">
          {resourceChoices.map((preset) => {
            const exists = additionalResources.some((r) => (r.code || r.number).toUpperCase() === preset.code)
            return (
              <Button
                key={preset.code}
                size="sm"
                variant={exists ? 'secondary' : 'outline'}
                disabled={exists}
                onClick={() => addResourcePreset(preset.code, preset.label, preset.kind)}
              >
                <FlaskConical className="mr-1.5 h-3.5 w-3.5" />
                {preset.code} · {preset.label}
              </Button>
            )
          })}
        </div>

        {additionalResources.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">
            No additional resources configured yet. Click a preset above or add a custom resource.
          </p>
        ) : (
          <div className="space-y-2">
            {additionalResources.map((room) => {
              const block = draft.blocks.find((b) => b.id === room.blockId)
              const codeVal = (room.code ?? room.number).toUpperCase()
              const isDup = duplicateResourceCodes.has(codeVal)
              return (
                <div
                  key={room.id}
                  className="grid gap-2 rounded-xl border border-[var(--color-border)] p-3 sm:grid-cols-[1fr_1.3fr_0.9fr_1fr_auto] sm:items-end"
                >
                  <Field label="Unique Code" hint={isDup ? 'Code must be unique' : undefined}>
                    <TextInput
                      value={room.code ?? room.number}
                      onChange={(e) => {
                        const c = e.target.value.toUpperCase()
                        patchRoom(room.id, { code: c, number: c })
                      }}
                      placeholder="e.g. MATH-LAB"
                    />
                  </Field>
                  <Field label="Facility Name">
                    <TextInput
                      value={room.name ?? ''}
                      onChange={(e) => patchRoom(room.id, { name: e.target.value })}
                      placeholder="e.g. Math Lab"
                    />
                  </Field>
                  <Field label="Category">
                    <NativeSelect
                      value={room.kind}
                      onChange={(e) => patchRoom(room.id, { kind: e.target.value })}
                      options={kindOptions}
                    />
                  </Field>
                  <Field label="Block">
                    <NativeSelect
                      value={room.blockId}
                      onChange={(e) => {
                        const b = draft.blocks.find((x) => x.id === e.target.value)
                        patchRoom(room.id, {
                          blockId: e.target.value,
                          buildingId: b?.buildings[0]?.id ?? '',
                          floorId: b?.buildings[0]?.floors[0]?.id ?? '',
                        })
                      }}
                      options={draft.blocks.map((b) => ({ value: b.id, label: b.name }))}
                    />
                  </Field>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Remove resource"
                    onClick={() => setDraft((d) => ({ ...d, rooms: d.rooms.filter((r) => r.id !== room.id) }))}
                  >
                    <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                  </Button>
                  {block && (
                    <span className="text-[11px] text-[var(--color-muted)] sm:col-span-5">
                      Located in {block.name}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Panel>

      <div className="flex flex-wrap gap-2">
        {blockPresets
          .filter((p) => !draft.blocks.some((b) => b.name === p.label))
          .map((p) => (
            <Button key={p.id} size="sm" variant="outline" onClick={() => addBlock(p.label)}>
              <Plus className="h-4 w-4" /> {p.label}
            </Button>
          ))}
        <Button size="sm" variant="outline" onClick={() => addBlock(`Block ${draft.blocks.length + 1}`)}>
          <Plus className="h-4 w-4" /> Custom block
        </Button>
      </div>

      {draft.blocks.map((block) => {
        const blockRooms = draft.rooms.filter((r) => r.blockId === block.id)
        const blockGrades = grades.filter((g) => !block.divisionId || g.divisionId === block.divisionId)
        return (
          <Panel
            key={block.id}
            title={block.name || 'Untitled block'}
            description={`${blockRooms.length} room(s)${isTemp(block.id) ? ' · new' : ''}`}
            actions={
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDraft((d) => ({ blocks: d.blocks.filter((b) => b.id !== block.id), rooms: d.rooms.filter((r) => r.blockId !== block.id) }))}
              >
                <Trash2 className="h-4 w-4 text-[var(--color-danger)]" /> Remove block
              </Button>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Block name">
                <TextInput value={block.name} onChange={(e) => patchBlock(block.id, { name: e.target.value })} />
              </Field>
              <Field label="Division">
                <NativeSelect
                  value={block.divisionId}
                  placeholder="Shared"
                  onChange={(e) => {
                    const divisionId = e.target.value
                    patchBlock(block.id, { divisionId })
                    const allowed = new Set(grades.filter((g) => !divisionId || g.divisionId === divisionId).map((g) => g.id))
                    setDraft((d) => ({
                      ...d,
                      rooms: d.rooms.map((r) =>
                        r.blockId === block.id && r.gradeId && !allowed.has(r.gradeId) ? { ...r, gradeId: '', sectionId: '' } : r,
                      ),
                    }))
                  }}
                  options={divisionOptions}
                />
              </Field>
            </div>
            <CustomFieldsRenderer entity="block" values={block.customFields} onChange={(customFields) => patchBlock(block.id, { customFields })} />

            {block.buildings.map((building) => (
              <div key={building.id} className="rounded-xl border border-[var(--color-border)] p-3 space-y-3">
                <div className="flex flex-wrap items-end gap-2">
                  <Building2 className="mb-2.5 h-4 w-4 text-[var(--color-muted)]" />
                  <Field label="Building" className="flex-1 min-w-48">
                    <TextInput
                      value={building.name}
                      onChange={(e) =>
                        patchBlock(block.id, {
                          buildings: block.buildings.map((b) => (b.id === building.id ? { ...b, name: e.target.value } : b)),
                        })
                      }
                    />
                  </Field>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      patchBlock(block.id, {
                        buildings: block.buildings.map((b) =>
                          b.id === building.id
                            ? { ...b, floors: [...b.floors, { id: localId('flr'), name: floorLabel(b.floors.length), level: b.floors.length }] }
                            : b,
                        ),
                      })
                    }
                  >
                    <Plus className="h-4 w-4" /> Floor
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={block.buildings.length <= 1}
                    onClick={() => {
                      patchBlock(block.id, { buildings: block.buildings.filter((b) => b.id !== building.id) })
                      setDraft((d) => ({ ...d, rooms: d.rooms.map((r) => (r.buildingId === building.id ? { ...r, buildingId: '', floorId: '' } : r)) }))
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                  </Button>
                </div>

                {building.floors.map((floor) => {
                  const floorRooms = blockRooms.filter((r) => r.floorId === floor.id && !r.isSpecial)
                  return (
                    <div key={floor.id} className="space-y-2 border-l-2 border-[var(--color-border)] pl-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">{floor.name}</p>
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              const num = roomNumber(block.name, floor.level, blockRooms.length + 1)
                              addRoom({
                                number: num,
                                code: num,
                                kind: 'classroom',
                                blockId: block.id,
                                buildingId: building.id,
                                floorId: floor.id,
                                isSpecial: false,
                                capacity: 30,
                              })
                            }}
                          >
                            <Plus className="h-4 w-4" /> Classroom
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={building.floors.length <= 1}
                            aria-label="Remove floor"
                            onClick={() => {
                              patchBlock(block.id, {
                                buildings: block.buildings.map((b) =>
                                  b.id === building.id ? { ...b, floors: b.floors.filter((f) => f.id !== floor.id) } : b,
                                ),
                              })
                              setDraft((d) => ({ ...d, rooms: d.rooms.filter((r) => r.floorId !== floor.id || r.isSpecial) }))
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                          </Button>
                        </div>
                      </div>
                      {floorRooms.map((room) => {
                        const grade = grades.find((g) => g.id === room.gradeId)
                        return (
                          <div key={room.id} className="grid gap-2 sm:grid-cols-[0.8fr_0.9fr_1fr_0.9fr_0.6fr_auto] sm:items-end">
                            <Field label="Classroom No./Code">
                              <TextInput
                                value={room.number}
                                onChange={(e) => patchRoom(room.id, { number: e.target.value, code: e.target.value.toUpperCase() })}
                              />
                            </Field>
                            <Field label="Type">
                              <NativeSelect value={room.kind} onChange={(e) => patchRoom(room.id, { kind: e.target.value })} options={kindOptions} />
                            </Field>
                            <Field label="Grade">
                              <NativeSelect
                                value={room.gradeId ?? ''}
                                disabled={room.kind !== 'classroom'}
                                placeholder="—"
                                onChange={(e) => patchRoom(room.id, { gradeId: e.target.value, sectionId: '' })}
                                options={blockGrades.map((g) => ({ value: g.id, label: g.name }))}
                              />
                            </Field>
                            <Field label="Section">
                              <NativeSelect
                                value={room.sectionId ?? ''}
                                disabled={room.kind !== 'classroom' || !grade}
                                placeholder="—"
                                onChange={(e) => patchRoom(room.id, { sectionId: e.target.value })}
                                options={(grade?.sections ?? []).map((s) => ({ value: s.id, label: s.name }))}
                              />
                            </Field>
                            <Field label="Seats">
                              <TextInput
                                type="number"
                                min={0}
                                value={room.capacity ?? ''}
                                disabled={room.kind !== 'classroom'}
                                onChange={(e) => patchRoom(room.id, { capacity: e.target.value === '' ? undefined : Number(e.target.value) })}
                              />
                            </Field>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Remove room"
                              onClick={() => setDraft((d) => ({ ...d, rooms: d.rooms.filter((r) => r.id !== room.id) }))}
                            >
                              <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                            </Button>
                            <CustomFieldsRenderer
                              entity="room"
                              className="sm:col-span-6"
                              values={room.customFields}
                              onChange={(customFields) => patchRoom(room.id, { customFields })}
                            />
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            ))}

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => patchBlock(block.id, { buildings: [...block.buildings, newBuilding(`Building ${block.buildings.length + 1}`)] })}
              >
                <Plus className="h-4 w-4" /> Building
              </Button>
              {blockGrades.length > 0 && (
                <NativeSelect
                  className="h-8 w-52 text-xs"
                  value=""
                  placeholder="Auto-create classrooms for grade…"
                  onChange={(e) => e.target.value && addRoomsForGrade(block, e.target.value)}
                  options={blockGrades.map((g) => ({ value: g.id, label: `${g.name} (${g.sections.length} section${g.sections.length === 1 ? '' : 's'})` }))}
                />
              )}
            </div>
          </Panel>
        )
      })}

      {draft.blocks.length === 0 && (
        <Panel>
          <p className="text-sm text-[var(--color-muted)]">No blocks yet. Add one from the presets above.</p>
        </Panel>
      )}
    </div>
  )
}
