import { useMemo, useState } from 'react'
import { Copy, FileSpreadsheet, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, PageLoader } from '@/components/ui'
import { cn } from '@/utils/cn'
import { useCurrentYear, useDivisions, useGrades, useSetupMutations, useStaffOptions, useYears } from '../hooks/useSetupData'
import { resourceService } from '../services/setupService'
import { Field, NativeSelect, Panel, SectionErrorState, StaffSelect, Stat, StepIntro, TextInput } from '../components/fields'
import { HolidayCalendar } from '../components/HolidayCalendar'
import { BulkImportModal, type BulkColumnDef } from '../components/BulkImportModal'
import { CustomFieldsRenderer } from '../components/CustomFieldsRenderer'
import { useDraft, useSaveRunner, useSectionController } from '../components/sectionControllerHooks'
import { isTemp, tempId, WEEKDAY_LABELS } from '../utils/setupUtils'
import type { AcademicYear, Holiday, RolloverPayload, Term } from '../types'

function yearOptions(current?: string): string[] {
  const now = new Date()
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  const list = Array.from({ length: 5 }, (_, i) => {
    const y = startYear + i
    return `${y}-${y + 1}`
  })
  if (current && !list.includes(current)) list.unshift(current)
  return list
}

function newYear(label: string): AcademicYear {
  const y = Number(label.slice(0, 4)) || new Date().getFullYear()
  return {
    id: tempId('ay'),
    label,
    status: 'draft',
    isCurrent: true,
    terms: [
      { id: tempId('term'), name: 'Term 1', start: `${y}-06-01`, end: `${y}-09-30` },
      { id: tempId('term'), name: 'Term 2', start: `${y}-10-12`, end: `${y}-12-18` },
      { id: tempId('term'), name: 'Term 3', start: `${y + 1}-01-04`, end: `${y + 1}-03-31` },
    ],
    holidays: [],
    weekends: [false, false, false, false, false, true, true],
    customFields: {},
  }
}

function countWorkingDays(terms: Term[], weekends: boolean[], holidays: Holiday[]): number {
  const validTerms = terms.filter((t) => t.start && t.end && t.start < t.end)
  if (!validTerms.length) return 0
  const holidaySet = new Set(holidays.map((h) => h.date))
  const seenDates = new Set<string>()
  let count = 0
  for (const term of validTerms) {
    const cur = new Date(`${term.start}T00:00:00Z`)
    const end = new Date(`${term.end}T00:00:00Z`)
    let guard = 0
    while (cur <= end && guard < 450) {
      guard += 1
      const iso = cur.toISOString().slice(0, 10)
      if (!seenDates.has(iso)) {
        seenDates.add(iso)
        const monIdx = (cur.getUTCDay() + 6) % 7
        if (!weekends[monIdx] && !holidaySet.has(iso)) {
          count += 1
        }
      }
      cur.setUTCDate(cur.getUTCDate() + 1)
    }
  }
  return count
}

function termErrors(terms: Term[]): string[] {
  const errs: string[] = []
  terms.forEach((t) => {
    if (!t.name.trim()) errs.push('Every term must have a name.')
    if (!t.start || !t.end || t.start >= t.end) {
      errs.push(`${t.name || 'Term'}: End date must be after start date.`)
    }
  })
  const sorted = [...terms].filter((t) => t.start && t.end && t.start < t.end).sort((a, b) => a.start.localeCompare(b.start))
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].start <= sorted[i - 1].end) {
      errs.push(`Terms overlap: "${sorted[i - 1].name}" and "${sorted[i].name}".`)
    }
  }
  return errs
}

const HOLIDAY_TYPES = [
  { value: 'national', label: 'National' },
  { value: 'school', label: 'School' },
  { value: 'exam', label: 'Exam' },
  { value: 'vacation', label: 'Vacation' },
]

const HOLIDAY_COLUMNS: BulkColumnDef[] = [
  { key: 'date', label: 'Date', required: true },
  { key: 'name', label: 'Holiday Name', required: true },
  { key: 'type', label: 'Type' },
]

const HOLIDAY_SAMPLE_CSV = `Date,Holiday Name,Type
2026-08-15,Independence Day,National
2026-10-02,Gandhi Jayanti,National
2026-11-09,Founder Day,School
2027-01-26,Republic Day,National`

export function AcademicYearSection() {
  const { data: years = [] } = useYears()
  const { year, isLoading, isError, error, refetch, isFetching } = useCurrentYear()
  const { data: divisions = [] } = useDivisions()
  const { data: grades = [] } = useGrades()
  const { data: staff = [] } = useStaffOptions()
  const { rollover } = useSetupMutations()

  const source = useMemo(() => (isLoading || isError ? undefined : year ?? newYear(yearOptions()[0])), [year, isLoading, isError])
  const { draft, setDraft, dirty, reload, discard } = useDraft<AcademicYear>(source, 'year')
  const run = useSaveRunner(reload)

  const [importOpen, setImportOpen] = useState(false)
  const [newYearModalOpen, setNewYearModalOpen] = useState(false)
  const [newYearLabel, setNewYearLabel] = useState(yearOptions()[1] ?? '2027-2028')
  const [rolloverOpen, setRolloverOpen] = useState(false)
  const [rolloverSourceYearId, setRolloverSourceYearId] = useState('')
  const [rolloverTargetLabel, setRolloverTargetLabel] = useState('')
  const [rolloverState, setRolloverState] = useState<RolloverPayload['divisions']>([])

  const validationMessages = useMemo(() => (draft ? termErrors(draft.terms) : []), [draft])

  useSectionController(
    () =>
      run(async () => {
        if (!draft) return
        if (validationMessages.length > 0) {
          throw new Error(validationMessages[0])
        }
        const terms = draft.terms.map((t) => ({ ...t, id: isTemp(t.id) ? '' : t.id }))
        const holidays = draft.holidays.map((h) => ({ ...h, id: isTemp(h.id) ? '' : h.id, type: h.type || 'school' }))
        const starts = draft.terms.map((t) => t.start).filter(Boolean).sort()
        const ends = draft.terms.map((t) => t.end).filter(Boolean).sort()
        const payload = {
          label: draft.label,
          terms,
          holidays,
          weekends: draft.weekends,
          start: starts[0] ?? '',
          end: ends[ends.length - 1] ?? '',
          isCurrent: true,
          customFields: draft.customFields ?? {},
        }
        if (isTemp(draft.id)) await resourceService.create('years', payload)
        else await resourceService.update('years', draft.id, payload)
      }, 'Academic year saved'),
    dirty || (!!draft && isTemp(draft.id)),
    draft,
    discard,
  )

  if (isError) {
    return (
      <SectionErrorState
        title="Could not load academic year"
        error={error}
        isRetrying={isFetching}
        onRetry={() => void refetch()}
      />
    )
  }

  if (!draft) return <PageLoader />

  const patch = (p: Partial<AcademicYear>) => setDraft((d) => ({ ...d, ...p }))
  const patchTerm = (id: string, p: Partial<Term>) =>
    patch({ terms: draft.terms.map((t) => (t.id === id ? { ...t, ...p } : t)) })
  const toggleHoliday = (date: string) =>
    patch({
      holidays: draft.holidays.some((h) => h.date === date)
        ? draft.holidays.filter((h) => h.date !== date)
        : [...draft.holidays, { id: tempId('hol'), date, name: 'Holiday', type: 'school' }],
    })

  const workingDaysPerWeek = draft.weekends.filter((w) => !w).length
  const totalWorkingDays = countWorkingDays(draft.terms, draft.weekends, draft.holidays)
  const sortedHolidays = [...draft.holidays].sort((a, b) => a.date.localeCompare(b.date))

  const openRolloverModal = () => {
    const srcId = years.find((y) => y.id === draft.id)?.id ?? years[0]?.id ?? ''
    const baseStart = Number(draft.label.slice(0, 4)) || new Date().getFullYear()
    setRolloverSourceYearId(srcId)
    setRolloverTargetLabel(`${baseStart + 1}-${baseStart + 2}`)
    const sortedDivs = [...divisions].sort((a, b) => a.order - b.order)
    setRolloverState(
      sortedDivs.map((div) => ({
        divisionId: div.id,
        enabled: true,
        grades: grades
          .filter((g) => g.divisionId === div.id)
          .sort((a, b) => a.order - b.order)
          .map((g) => ({
            gradeId: g.id,
            enabled: true,
            coordinatorId: g.coordinatorId ?? '',
            sections: g.sections.map((s) => ({
              sectionId: s.id,
              enabled: true,
              classTeacherIds: s.classTeacherIds ?? [],
            })),
          })),
      })),
    )
    setRolloverOpen(true)
  }

  const handleApplyRollover = async () => {
    if (!rolloverSourceYearId || !rolloverTargetLabel.trim()) {
      toast.error('Choose a source academic year and target label.')
      return
    }
    await rollover.mutateAsync({
      sourceYearId: rolloverSourceYearId,
      targetLabel: rolloverTargetLabel.trim(),
      divisions: rolloverState,
    })
    setRolloverOpen(false)
    reload()
  }

  const handleCreateNewYear = async () => {
    const lbl = newYearLabel.trim()
    if (!lbl) return
    const { id: _tempId, ...payload } = newYear(lbl)
    void _tempId
    const created = await resourceService.create<AcademicYear>('years', payload)
    toast.success(`Academic year ${created.label} created`)
    setNewYearModalOpen(false)
    reload()
  }

  return (
    <div className="space-y-6">
      <StepIntro
        eyebrow="Step 2 · Calendar & Rollover"
        title="Academic year, terms, holidays & rollover"
        description="Create or roll over an academic year, define terms, mark weekly offs and holidays, and review total working days."
      />

      <Panel
        title="Academic year & weekly schedule"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setNewYearModalOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> New Academic Year
            </Button>
            {years.length > 0 && grades.length > 0 && (
              <Button size="sm" variant="secondary" onClick={openRolloverModal}>
                <Copy className="mr-1.5 h-4 w-4" /> Rollover from Previous Academic Year
              </Button>
            )}
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Academic year">
            <NativeSelect
              value={draft.label}
              onChange={(e) => patch({ label: e.target.value })}
              options={yearOptions(draft.label).map((y) => ({ value: y, label: y }))}
            />
          </Field>
          <Field label="Working days" hint="Click a day to toggle weekly off (dark = closed).">
            <div className="flex flex-wrap gap-2 pt-1">
              {WEEKDAY_LABELS.map((day, i) => {
                const closed = draft.weekends[i]
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => patch({ weekends: draft.weekends.map((w, j) => (j === i ? !w : w)) })}
                    className={cn(
                      'rounded-full px-3 py-1 text-sm font-medium transition-colors',
                      closed
                        ? 'bg-[var(--color-foreground)] text-[var(--color-background)]'
                        : 'border border-[var(--color-primary)] bg-[var(--color-primary)]/15 text-[var(--color-foreground)]',
                    )}
                  >
                    {day}
                  </button>
                )
              })}
            </div>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Working days / week" value={workingDaysPerWeek} />
          <Stat label="Terms configured" value={draft.terms.length} />
          <Stat label="Holidays marked" value={draft.holidays.length} />
          <Stat label="Total Working Days" value={totalWorkingDays} />
        </div>

        <CustomFieldsRenderer
          entity="academicYear"
          values={draft.customFields}
          onChange={(customFields) => patch({ customFields })}
        />
      </Panel>

      <Panel
        title="Terms"
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              patch({ terms: [...draft.terms, { id: tempId('term'), name: `Term ${draft.terms.length + 1}`, start: '', end: '' }] })
            }
          >
            <Plus className="h-4 w-4" /> Term
          </Button>
        }
      >
        {draft.terms.map((t) => (
          <div key={t.id} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
            <Field label="Name">
              <TextInput value={t.name} onChange={(e) => patchTerm(t.id, { name: e.target.value })} />
            </Field>
            <Field label="Start">
              <TextInput type="date" value={t.start} onChange={(e) => patchTerm(t.id, { start: e.target.value })} />
            </Field>
            <Field label="End">
              <TextInput type="date" value={t.end} onChange={(e) => patchTerm(t.id, { end: e.target.value })} />
            </Field>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Remove term"
              disabled={draft.terms.length <= 1}
              onClick={() => patch({ terms: draft.terms.filter((x) => x.id !== t.id) })}
            >
              <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
            </Button>
          </div>
        ))}
        {validationMessages.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--color-danger)]">
            {validationMessages.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Holidays & weekends calendar"
        description={`${draft.holidays.length} holiday(s) marked · ${totalWorkingDays} total working days calculated across terms.`}
        actions={
          <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Import CSV / Excel
          </Button>
        }
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <HolidayCalendar
            holidayDates={draft.holidays.map((h) => h.date)}
            weekends={draft.weekends}
            ranges={draft.terms}
            onToggle={toggleHoliday}
          />
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {sortedHolidays.length === 0 && (
              <p className="text-sm text-[var(--color-muted)]">No holidays yet. Click days on the calendar or import via CSV/Excel.</p>
            )}
            {sortedHolidays.map((h) => (
              <div key={h.id} className="grid grid-cols-[100px_1fr_110px_auto] items-center gap-2">
                <span className="text-xs font-medium tabular-nums text-[var(--color-muted)]">{h.date}</span>
                <TextInput
                  value={h.name}
                  onChange={(e) =>
                    patch({ holidays: draft.holidays.map((x) => (x.id === h.id ? { ...x, name: e.target.value } : x)) })
                  }
                />
                <NativeSelect
                  value={h.type || 'school'}
                  onChange={(e) =>
                    patch({ holidays: draft.holidays.map((x) => (x.id === h.id ? { ...x, type: e.target.value } : x)) })
                  }
                  options={HOLIDAY_TYPES}
                />
                <Button size="icon-sm" variant="ghost" aria-label="Remove holiday" onClick={() => toggleHoliday(h.date)}>
                  <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <BulkImportModal<Omit<Holiday, 'id'>>
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Bulk Import School Holidays"
        description="Upload or paste rows with Date (YYYY-MM-DD), Holiday Name, and optional Type (National, School, Exam, Vacation)."
        templateFilename="holidays-template.csv"
        sampleCsvContent={HOLIDAY_SAMPLE_CSV}
        columns={HOLIDAY_COLUMNS}
        validateRow={(raw) => {
          const errors: string[] = []
          const date = raw.date.trim()
          const name = raw.name.trim()
          const type = (raw.type || 'school').trim().toLowerCase()
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push('Date must be YYYY-MM-DD')
          if (!name) errors.push('Holiday Name is required')
          return {
            errors,
            parsed: errors.length === 0 ? { date, name, type } : undefined,
          }
        }}
        onImport={(rows) => {
          const byDate = new Map(draft.holidays.map((h) => [h.date, h]))
          rows.forEach((r) => {
            const existing = byDate.get(r.date)
            if (existing) byDate.set(r.date, { ...existing, name: r.name, type: r.type })
            else byDate.set(r.date, { id: tempId('hol'), date: r.date, name: r.name, type: r.type })
          })
          patch({ holidays: [...byDate.values()] })
          toast.success(`Imported ${rows.length} holiday(s)`)
        }}
      />

      <Dialog open={newYearModalOpen} onOpenChange={setNewYearModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Create Academic Year</DialogTitle>
          </DialogHeader>
          <Field label="Academic Year Label" hint="e.g. 2026-2027">
            <TextInput value={newYearLabel} onChange={(e) => setNewYearLabel(e.target.value)} placeholder="2026-2027" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewYearModalOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateNewYear}>Create Year</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rolloverOpen} onOpenChange={setRolloverOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Division-wise Academic Year Rollover Preview</DialogTitle>
            <p className="text-sm text-[var(--color-muted)]">
              Clone Divisions, Years/Grades, and Sections from a previous academic year. Toggle specific sections on/off and adjust Grade Coordinators or Class Teachers before applying.
            </p>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Source Academic Year">
              <NativeSelect
                value={rolloverSourceYearId}
                onChange={(e) => setRolloverSourceYearId(e.target.value)}
                options={years.map((y) => ({ value: y.id, label: y.label }))}
              />
            </Field>
            <Field label="New Academic Year Label">
              <TextInput
                value={rolloverTargetLabel}
                onChange={(e) => setRolloverTargetLabel(e.target.value)}
                placeholder="e.g. 2026-2027"
              />
            </Field>
          </div>

          <div className="space-y-4">
            {rolloverState.map((divItem) => {
              const div = divisions.find((d) => d.id === divItem.divisionId)
              if (!div) return null
              return (
                <div key={div.id} className="rounded-xl border border-[var(--color-border)] p-4 space-y-3">
                  <label className="flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--color-primary)]"
                      checked={divItem.enabled}
                      onChange={(e) =>
                        setRolloverState((prev) =>
                          prev.map((d) => (d.divisionId === div.id ? { ...d, enabled: e.target.checked } : d)),
                        )
                      }
                    />
                    <span>{div.name}</span>
                    <span className="text-xs font-normal text-[var(--color-muted)]">
                      ({divItem.grades.filter((g) => g.enabled).length} grades enabled)
                    </span>
                  </label>

                  {divItem.enabled && (
                    <div className="space-y-3 pl-4 border-l-2 border-[var(--color-border)]">
                      {divItem.grades.map((gItem) => {
                        const grade = grades.find((x) => x.id === gItem.gradeId)
                        if (!grade) return null
                        return (
                          <div key={grade.id} className="rounded-lg border border-[var(--color-border)]/70 p-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="flex items-center gap-2 text-sm font-medium">
                                <input
                                  type="checkbox"
                                  className="h-4 w-4 accent-[var(--color-primary)]"
                                  checked={gItem.enabled}
                                  onChange={(e) =>
                                    setRolloverState((prev) =>
                                      prev.map((d) =>
                                        d.divisionId === div.id
                                          ? {
                                              ...d,
                                              grades: d.grades.map((g) =>
                                                g.gradeId === grade.id ? { ...g, enabled: e.target.checked } : g,
                                              ),
                                            }
                                          : d,
                                      ),
                                    )
                                  }
                                />
                                <span>{grade.name}</span>
                              </label>
                              <div className="w-60">
                                <StaffSelect
                                  className="h-8 text-xs"
                                  staff={staff}
                                  value={gItem.coordinatorId}
                                  placeholder="Grade Coordinator"
                                  onChange={(coordinatorId) =>
                                    setRolloverState((prev) =>
                                      prev.map((d) =>
                                        d.divisionId === div.id
                                          ? {
                                              ...d,
                                              grades: d.grades.map((g) =>
                                                g.gradeId === grade.id ? { ...g, coordinatorId } : g,
                                              ),
                                            }
                                          : d,
                                      ),
                                    )
                                  }
                                />
                              </div>
                            </div>

                            {gItem.enabled && (
                              <div className="grid gap-2 sm:grid-cols-2 pl-4">
                                {gItem.sections.map((sItem) => {
                                  const sec = grade.sections.find((s) => s.id === sItem.sectionId)
                                  if (!sec) return null
                                  return (
                                    <div
                                      key={sec.id}
                                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--color-background)] px-2.5 py-1.5"
                                    >
                                      <label className="flex items-center gap-2 text-xs font-medium">
                                        <input
                                          type="checkbox"
                                          className="h-3.5 w-3.5 accent-[var(--color-primary)]"
                                          checked={sItem.enabled}
                                          onChange={(e) =>
                                            setRolloverState((prev) =>
                                              prev.map((d) =>
                                                d.divisionId === div.id
                                                  ? {
                                                      ...d,
                                                      grades: d.grades.map((g) =>
                                                        g.gradeId === grade.id
                                                          ? {
                                                              ...g,
                                                              sections: g.sections.map((s) =>
                                                                s.sectionId === sec.id
                                                                  ? { ...s, enabled: e.target.checked }
                                                                  : s,
                                                              ),
                                                            }
                                                          : g,
                                                      ),
                                                    }
                                                  : d,
                                              ),
                                            )
                                          }
                                        />
                                        <span>Section {sec.name}</span>
                                      </label>
                                      <div className="w-40">
                                        <StaffSelect
                                          className="h-7 text-xs"
                                          staff={staff}
                                          value={sItem.classTeacherIds?.[0] ?? ''}
                                          placeholder="Class Teacher"
                                          onChange={(tid) =>
                                            setRolloverState((prev) =>
                                              prev.map((d) =>
                                                d.divisionId === div.id
                                                  ? {
                                                      ...d,
                                                      grades: d.grades.map((g) =>
                                                        g.gradeId === grade.id
                                                          ? {
                                                              ...g,
                                                              sections: g.sections.map((s) =>
                                                                s.sectionId === sec.id
                                                                  ? { ...s, classTeacherIds: tid ? [tid] : [] }
                                                                  : s,
                                                              ),
                                                            }
                                                          : g,
                                                      ),
                                                    }
                                                  : d,
                                              ),
                                            )
                                          }
                                        />
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setRolloverOpen(false)}>Cancel</Button>
            <Button isLoading={rollover.isPending} onClick={handleApplyRollover}>
              Apply Rollover &amp; Create New Year
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
