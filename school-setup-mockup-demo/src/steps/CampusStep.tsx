import { useState } from 'react'
import {
  BLOCK_NAME_PRESETS,
  ROOM_KINDS,
  SPECIAL_ROOM_PRESETS,
  type RoomKind,
} from '../mock/catalog'
import { Field, TextInput, TextSelect } from '../components/Field'
import {
  blockRooms,
  campusStats,
  floorLabel,
  retargetBlock,
  roomNumber,
  uid,
  useSetup,
  type Block,
  type Building,
  type Floor,
  type Grade,
  type Room,
} from '../state/SetupContext'

function newBuilding(name = 'Main Building'): Building {
  return {
    id: uid('bld'),
    name,
    floors: [{ id: uid('flr'), name: floorLabel(0), rooms: [] }],
  }
}

export function CampusStep() {
  const { state, setState } = useSetup()
  const stats = campusStats(state.blocks)

  const updateBlocks = (updater: (blocks: Block[]) => Block[]) =>
    setState((prev) => ({ ...prev, blocks: updater(prev.blocks) }))

  const patchBlock = (blockId: string, fn: (block: Block) => Block) =>
    updateBlocks((blocks) => blocks.map((b) => (b.id === blockId ? fn(b) : b)))

  const addBlock = (name: string) =>
    updateBlocks((blocks) => [
      ...blocks,
      {
        id: uid('blk'),
        name,
        divisionId: state.divisions[0]?.id ?? '',
        buildings: [newBuilding()],
        specialRooms: [],
      },
    ])

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
        Campus
      </p>
      <h2 className="font-display mt-2 text-4xl font-semibold tracking-tight">
        Blocks, buildings, floors & rooms
      </h2>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Map the campus as Block → Building → Floor → Room. Classrooms link to a grade and
        section. Each block also keeps its own special rooms such as labs and libraries.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="Blocks" value={state.blocks.length} />
        <Stat label="Buildings" value={stats.buildings} />
        <Stat label="Floors" value={stats.floors} />
        <Stat label="Classrooms" value={stats.classrooms} />
        <Stat label="Special rooms" value={stats.special + stats.otherRooms} />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {BLOCK_NAME_PRESETS.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => addBlock(name)}
            className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium"
          >
            + {name}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-5">
        {state.blocks.length === 0 ? (
          <div className="rounded-[var(--radius)] border border-dashed border-[var(--line)] bg-[var(--surface)] p-6 text-sm text-[var(--ink-soft)]">
            No blocks yet. Add Block A, B, C, or a division block to place rooms.
          </div>
        ) : null}

        {state.blocks.map((block) => (
          <BlockCard
            key={block.id}
            block={block}
            grades={state.divisions.find((d) => d.id === block.divisionId)?.grades ?? []}
            divisions={state.divisions}
            onPatch={(fn) => patchBlock(block.id, fn)}
            onRetarget={(divisionId) =>
              patchBlock(block.id, (b) => retargetBlock(b, divisionId, state.divisions))
            }
            onRemove={() => updateBlocks((blocks) => blocks.filter((b) => b.id !== block.id))}
          />
        ))}
      </div>
    </div>
  )
}

function BlockCard({
  block,
  grades,
  divisions,
  onPatch,
  onRetarget,
  onRemove,
}: {
  block: Block
  grades: Grade[]
  divisions: { id: string; name: string }[]
  onPatch: (fn: (block: Block) => Block) => void
  onRetarget: (divisionId: string) => void
  onRemove: () => void
}) {
  const rooms = blockRooms(block)
  const floorCount = block.buildings.reduce((n, b) => n + b.floors.length, 0)

  const patchBuilding = (buildingId: string, fn: (b: Building) => Building) =>
    onPatch((current) => ({
      ...current,
      buildings: current.buildings.map((b) => (b.id === buildingId ? fn(b) : b)),
    }))

  const patchSpecial = (roomId: string, patch: Partial<Room>) =>
    onPatch((current) => ({
      ...current,
      specialRooms: current.specialRooms.map((r) => {
        if (r.id !== roomId) return r
        const next = { ...r, ...patch }
        if ('buildingId' in patch && patch.buildingId !== r.buildingId) {
          next.floorId = undefined
        }
        return next
      }),
    }))

  return (
    <section className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] backdrop-blur">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Block name">
          <TextInput
            value={block.name}
            onChange={(e) => onPatch((current) => ({ ...current, name: e.target.value }))}
          />
        </Field>
        <Field label="Division">
          <TextSelect value={block.divisionId} onChange={(e) => onRetarget(e.target.value)}>
            <option value="">Shared / unassigned</option>
            {divisions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </TextSelect>
        </Field>
        <button
          type="button"
          onClick={onRemove}
          className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--danger)]"
        >
          Remove block
        </button>
      </div>
      <p className="mt-3 text-sm text-[var(--ink-soft)]">
        {block.buildings.length} buildings · {floorCount} floors · {rooms.length} rooms ·{' '}
        {block.specialRooms.length} special rooms
      </p>

      <div className="mt-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-[var(--ink-soft)]">Buildings</p>
          <button
            type="button"
            onClick={() =>
              onPatch((current) => ({
                ...current,
                buildings: [
                  ...current.buildings,
                  newBuilding(`Building ${current.buildings.length + 1}`),
                ],
              }))
            }
            className="text-sm font-medium text-[var(--teal)]"
          >
            + Building
          </button>
        </div>
        {block.buildings.map((building) => (
          <BuildingCard
            key={building.id}
            blockName={block.name}
            building={building}
            grades={grades}
            onPatch={(fn) => patchBuilding(building.id, fn)}
            onRemove={() =>
              onPatch((current) => ({
                ...current,
                buildings: current.buildings.filter((b) => b.id !== building.id),
                specialRooms: current.specialRooms.map((r) =>
                  r.buildingId === building.id
                    ? { ...r, buildingId: undefined, floorId: undefined }
                    : r,
                ),
              }))
            }
          />
        ))}
      </div>

      <div className="mt-5 space-y-3 rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-[var(--ink-soft)]">
            Special rooms for {block.name || 'this block'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SPECIAL_ROOM_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() =>
                  onPatch((current) => ({
                    ...current,
                    specialRooms: [
                      ...current.specialRooms,
                      { id: uid('room'), number: preset.name, kind: preset.kind },
                    ],
                  }))
                }
                className="rounded-full border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-soft)] hover:border-[var(--teal)]"
              >
                + {preset.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                onPatch((current) => ({
                  ...current,
                  specialRooms: [
                    ...current.specialRooms,
                    { id: uid('room'), number: 'New room', kind: 'other' },
                  ],
                }))
              }
              className="rounded-full border border-dashed border-[var(--line)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--teal)]"
            >
              + Custom
            </button>
          </div>
        </div>
        {block.specialRooms.length === 0 ? (
          <p className="text-xs text-[var(--ink-soft)]">No special rooms yet.</p>
        ) : null}
        {block.specialRooms.map((room) => {
          const building = block.buildings.find((b) => b.id === room.buildingId)
          return (
            <div
              key={room.id}
              className="grid gap-3 rounded-lg border border-[var(--line)] bg-[var(--paper)]/60 p-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_auto] lg:items-end"
            >
              <Field label="Room name">
                <TextInput
                  value={room.number}
                  onChange={(e) => patchSpecial(room.id, { number: e.target.value })}
                />
              </Field>
              <Field label="Type">
                <TextSelect
                  value={room.kind}
                  onChange={(e) => patchSpecial(room.id, { kind: e.target.value as RoomKind })}
                >
                  {ROOM_KINDS.filter((k) => k.kind !== 'classroom').map((k) => (
                    <option key={k.kind} value={k.kind}>
                      {k.label}
                    </option>
                  ))}
                </TextSelect>
              </Field>
              <Field label="Building">
                <TextSelect
                  value={room.buildingId ?? ''}
                  onChange={(e) =>
                    patchSpecial(room.id, { buildingId: e.target.value || undefined })
                  }
                >
                  <option value="">Not placed</option>
                  {block.buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </TextSelect>
              </Field>
              <Field label="Floor">
                <TextSelect
                  value={room.floorId ?? ''}
                  disabled={!building}
                  onChange={(e) =>
                    patchSpecial(room.id, { floorId: e.target.value || undefined })
                  }
                >
                  <option value="">—</option>
                  {building?.floors.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </TextSelect>
              </Field>
              <button
                type="button"
                onClick={() =>
                  onPatch((current) => ({
                    ...current,
                    specialRooms: current.specialRooms.filter((r) => r.id !== room.id),
                  }))
                }
                className="pb-2.5 text-sm text-[var(--danger)]"
              >
                Remove
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function BuildingCard({
  blockName,
  building,
  grades,
  onPatch,
  onRemove,
}: {
  blockName: string
  building: Building
  grades: Grade[]
  onPatch: (fn: (b: Building) => Building) => void
  onRemove: () => void
}) {
  const [open, setOpen] = useState(true)
  const roomCount = building.floors.reduce((n, f) => n + f.rooms.length, 0)

  const patchFloor = (floorId: string, fn: (f: Floor) => Floor) =>
    onPatch((b) => ({ ...b, floors: b.floors.map((f) => (f.id === floorId ? fn(f) : f)) }))

  return (
    <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/80">
      <div className="flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[12rem] flex-1">
          <Field label="Building">
            <TextInput
              value={building.name}
              onChange={(e) => onPatch((b) => ({ ...b, name: e.target.value }))}
            />
          </Field>
        </div>
        <p className="pb-2.5 text-sm text-[var(--ink-soft)]">
          {building.floors.length} floors · {roomCount} rooms
        </p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="pb-2.5 text-sm font-medium text-[var(--teal)]"
        >
          {open ? 'Collapse' : 'Expand'}
        </button>
        <button type="button" onClick={onRemove} className="pb-2.5 text-sm text-[var(--danger)]">
          Remove
        </button>
      </div>

      {open ? (
        <div className="space-y-3 border-t border-[var(--line)] p-4">
          {building.floors.map((floor, floorIndex) => (
            <FloorSection
              key={floor.id}
              blockName={blockName}
              floor={floor}
              floorIndex={floorIndex}
              grades={grades}
              onPatch={(fn) => patchFloor(floor.id, fn)}
              onRemove={() =>
                onPatch((b) => ({ ...b, floors: b.floors.filter((f) => f.id !== floor.id) }))
              }
            />
          ))}
          <button
            type="button"
            onClick={() =>
              onPatch((b) => ({
                ...b,
                floors: [
                  ...b.floors,
                  { id: uid('flr'), name: floorLabel(b.floors.length), rooms: [] },
                ],
              }))
            }
            className="text-sm font-medium text-[var(--teal)]"
          >
            + Floor
          </button>
        </div>
      ) : null}
    </div>
  )
}

function FloorSection({
  blockName,
  floor,
  floorIndex,
  grades,
  onPatch,
  onRemove,
}: {
  blockName: string
  floor: Floor
  floorIndex: number
  grades: Grade[]
  onPatch: (fn: (f: Floor) => Floor) => void
  onRemove: () => void
}) {
  const [gradeToAdd, setGradeToAdd] = useState('')

  const nextNumber = (offset = 0) =>
    roomNumber(blockName, floorIndex, floor.rooms.length + 1 + offset)

  const patchRoom = (roomId: string, patch: Partial<Room>) =>
    onPatch((f) => ({
      ...f,
      rooms: f.rooms.map((r) => {
        if (r.id !== roomId) return r
        const next = { ...r, ...patch }
        if (next.kind !== 'classroom') {
          next.gradeId = undefined
          next.sectionId = undefined
        }
        return next
      }),
    }))

  const addRoomsForGrade = () => {
    const grade = grades.find((g) => g.id === gradeToAdd)
    if (!grade) return
    const taken = new Set(floor.rooms.map((r) => r.sectionId))
    const sections = grade.sections.filter((s) => !taken.has(s.id))
    onPatch((f) => ({
      ...f,
      rooms: [
        ...f.rooms,
        ...sections.map((section, i) => ({
          id: uid('room'),
          number: nextNumber(i),
          kind: 'classroom' as const,
          gradeId: grade.id,
          sectionId: section.id,
          capacity: section.capacity,
        })),
      ],
    }))
    setGradeToAdd('')
  }

  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--paper)]/50 p-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[10rem] flex-1">
          <Field label="Floor">
            <TextInput
              value={floor.name}
              onChange={(e) => onPatch((f) => ({ ...f, name: e.target.value }))}
            />
          </Field>
        </div>
        {grades.length > 0 ? (
          <div className="flex items-end gap-2">
            <Field label="Rooms for grade">
              <TextSelect value={gradeToAdd} onChange={(e) => setGradeToAdd(e.target.value)}>
                <option value="">Select grade</option>
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.sections.length})
                  </option>
                ))}
              </TextSelect>
            </Field>
            <button
              type="button"
              disabled={!gradeToAdd}
              onClick={addRoomsForGrade}
              className="mb-0.5 rounded-[var(--radius-sm)] bg-[var(--ink)] px-3 py-2.5 text-sm font-medium text-white disabled:opacity-40"
            >
              Add
            </button>
          </div>
        ) : null}
        <button type="button" onClick={onRemove} className="pb-2.5 text-sm text-[var(--danger)]">
          Remove floor
        </button>
      </div>

      <div className="mt-3 space-y-2">
        {floor.rooms.map((room) => {
          const grade = grades.find((g) => g.id === room.gradeId)
          return (
            <div
              key={room.id}
              className="grid gap-2 rounded-md border border-[var(--line)] bg-white/90 p-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_0.7fr_auto] lg:items-end"
            >
              <Field label="Room no.">
                <TextInput
                  value={room.number}
                  onChange={(e) => patchRoom(room.id, { number: e.target.value })}
                />
              </Field>
              <Field label="Type">
                <TextSelect
                  value={room.kind}
                  onChange={(e) => patchRoom(room.id, { kind: e.target.value as RoomKind })}
                >
                  {ROOM_KINDS.map((k) => (
                    <option key={k.kind} value={k.kind}>
                      {k.label}
                    </option>
                  ))}
                </TextSelect>
              </Field>
              <Field label="Grade">
                <TextSelect
                  value={room.gradeId ?? ''}
                  disabled={room.kind !== 'classroom'}
                  onChange={(e) =>
                    patchRoom(room.id, {
                      gradeId: e.target.value || undefined,
                      sectionId: undefined,
                    })
                  }
                >
                  <option value="">—</option>
                  {grades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </TextSelect>
              </Field>
              <Field label="Section">
                <TextSelect
                  value={room.sectionId ?? ''}
                  disabled={!grade}
                  onChange={(e) =>
                    patchRoom(room.id, { sectionId: e.target.value || undefined })
                  }
                >
                  <option value="">—</option>
                  {grade?.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </TextSelect>
              </Field>
              <Field label="Seats">
                <TextInput
                  type="number"
                  min={1}
                  value={room.capacity ?? ''}
                  onChange={(e) =>
                    patchRoom(room.id, { capacity: Number(e.target.value) || undefined })
                  }
                />
              </Field>
              <button
                type="button"
                onClick={() =>
                  onPatch((f) => ({ ...f, rooms: f.rooms.filter((r) => r.id !== room.id) }))
                }
                className="pb-2.5 text-sm text-[var(--danger)]"
              >
                ×
              </button>
            </div>
          )
        })}
        <button
          type="button"
          onClick={() =>
            onPatch((f) => ({
              ...f,
              rooms: [
                ...f.rooms,
                { id: uid('room'), number: nextNumber(), kind: 'classroom', capacity: 30 },
              ],
            }))
          }
          className="text-sm font-medium text-[var(--teal)]"
        >
          + Room
        </button>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/80 px-3 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-soft)]">
        {label}
      </p>
      <p className="font-display mt-1 text-2xl font-semibold text-[var(--ink)]">{value}</p>
    </div>
  )
}
