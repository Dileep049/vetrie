import { useMemo, useState } from 'react'
import { Check, Search, Users, X } from 'lucide-react'
import type {
  CalendarAudienceScope,
  CalendarAudienceTargets,
  CalendarOptionsResponse,
} from '../../types/calendar'
import { formatAttendanceGrade } from '../../utils/attendanceUtils'
import { Badge, Input } from '@/components/ui'

const AUDIENCE_SCOPE_OPTIONS: Array<{
  value: CalendarAudienceScope
  label: string
  hint?: string
}> = [
  { value: 'all_users', label: 'All Users' },
  { value: 'all_students', label: 'All Students' },
  { value: 'all_parents', label: 'All Parents' },
  { value: 'all_staff', label: 'All Staff' },
  { value: 'academic_staff', label: 'Academic Staff' },
  { value: 'administrative_staff', label: 'Administrative Staff' },
  { value: 'class_teachers', label: 'Class Teachers' },
  { value: 'subject_teachers', label: 'Subject Teachers' },
  { value: 'coordinators', label: 'Coordinators' },
  { value: 'selected_departments', label: 'Selected Departments' },
  { value: 'selected_grades', label: 'Selected Grades' },
  { value: 'selected_sections', label: 'Selected Sections' },
  { value: 'selected_students', label: 'Selected Students' },
  { value: 'selected_parents', label: 'Selected Parents' },
  { value: 'selected_staff', label: 'Selected Staff Members' },
  { value: 'individual_users', label: 'Individual Users' },
  { value: 'only_me', label: 'Only Me', hint: 'Private event' },
]

function SearchableTargetPicker({
  title,
  items,
  selectedIds,
  onToggle,
}: {
  title: string
  items: Array<{ id: string; label: string; sub?: string }>
  selectedIds: string[]
  onToggle: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) || (i.sub ? i.sub.toLowerCase().includes(q) : false),
    )
  }, [items, query])

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--color-foreground)]">{title}</span>
        <span className="text-[11px] text-[var(--color-muted)]">{selectedIds.length} selected</span>
      </div>
      <div className="relative">
        <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-[var(--color-muted)]" />
        <Input
          placeholder={`Search ${title.toLowerCase()}...`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-8 pl-8 text-xs"
        />
      </div>
      <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
        {filtered.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)] py-2 text-center">No matching options</p>
        ) : (
          filtered.map((item) => {
            const active = selectedIds.includes(item.id)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onToggle(item.id)}
                className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--color-primary)]/12 text-[var(--color-primary)] font-semibold'
                    : 'hover:bg-[var(--color-card)]'
                }`}
              >
                <span className="truncate">
                  {item.label}
                  {item.sub && (
                    <span className="text-[11px] text-[var(--color-muted)] font-normal ml-1.5">
                      · {item.sub}
                    </span>
                  )}
                </span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}

export function CalendarAudienceSelector({
  label = 'Visible To',
  required = true,
  scopes,
  targets,
  options,
  error,
  onChange,
}: {
  label?: string
  required?: boolean
  scopes: CalendarAudienceScope[]
  targets: CalendarAudienceTargets
  options?: CalendarOptionsResponse
  error?: string
  onChange: (nextScopes: CalendarAudienceScope[], nextTargets: CalendarAudienceTargets) => void
}) {
  const [scopeSearch, setScopeSearch] = useState('')
  const [dropdownOpen, setDropdownOpen] = useState(false)

  const filteredScopes = useMemo(() => {
    const q = scopeSearch.trim().toLowerCase()
    if (!q) return AUDIENCE_SCOPE_OPTIONS
    return AUDIENCE_SCOPE_OPTIONS.filter((o) => o.label.toLowerCase().includes(q))
  }, [scopeSearch])

  const toggleScope = (scopeVal: CalendarAudienceScope) => {
    if (scopeVal === 'only_me') {
      onChange(scopes.includes('only_me') ? [] : ['only_me'], {})
      return
    }
    const base = scopes.filter((s) => s !== 'only_me')
    const next = base.includes(scopeVal)
      ? base.filter((s) => s !== scopeVal)
      : [...base, scopeVal]
    onChange(next, targets)
  }

  const toggleTarget = (key: keyof CalendarAudienceTargets, id: string) => {
    const cur = targets[key] ?? []
    const nextArr = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
    onChange(scopes, { ...targets, [key]: nextArr })
  }

  const specificCount =
    (targets.departments?.length ?? 0) +
    (targets.grades?.length ?? 0) +
    (targets.sections?.length ?? 0) +
    (targets.studentIds?.length ?? 0) +
    (targets.parentIds?.length ?? 0) +
    (targets.staffIds?.length ?? 0) +
    (targets.userIds?.length ?? 0)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-sm font-medium">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
        <span className="text-xs text-[var(--color-muted)] flex items-center gap-1">
          <Users className="h-3.5 w-3.5" />
          {scopes.length} group{scopes.length === 1 ? '' : 's'}
          {specificCount > 0 ? ` · ${specificCount} specific recipient(s)` : ''}
        </span>
      </div>

      {/* Selected Chips */}
      {scopes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {scopes.map((s) => {
            const meta = AUDIENCE_SCOPE_OPTIONS.find((o) => o.value === s)
            return (
              <Badge
                key={s}
                variant="outline"
                className="border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] gap-1 pr-1"
              >
                <span>{meta?.label ?? s}</span>
                <button
                  type="button"
                  onClick={() => toggleScope(s)}
                  className="rounded-full p-0.5 hover:bg-[var(--color-primary)]/15 cursor-pointer"
                  aria-label={`Remove ${meta?.label ?? s}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )
          })}
        </div>
      )}

      {/* Searchable Multi-Select Control */}
      <div className="relative">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-3 top-2.5 text-[var(--color-muted)]" />
          <Input
            placeholder="Search and select audience (e.g. All Users, Selected Grades, Only Me)..."
            value={scopeSearch}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setScopeSearch(e.target.value)
              setDropdownOpen(true)
            }}
            className="pl-9 pr-20 h-9 text-sm"
          />
          <button
            type="button"
            onClick={() => setDropdownOpen((o) => !o)}
            className="absolute right-2 top-1.5 rounded-md px-2 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 cursor-pointer"
          >
            {dropdownOpen ? 'Done' : 'Browse'}
          </button>
        </div>

        {dropdownOpen && (
          <div className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-md p-1.5 space-y-0.5">
            {filteredScopes.map((opt) => {
              const active = scopes.includes(opt.value)
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleScope(opt.value)}
                  className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--color-primary)]/12 text-[var(--color-primary)] font-semibold'
                      : 'hover:bg-[var(--color-surface)]'
                  }`}
                >
                  <span>
                    {opt.label}
                    {opt.hint && (
                      <span className="ml-2 text-xs text-[var(--color-muted)] font-normal">
                        ({opt.hint})
                      </span>
                    )}
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0" />}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Dependent Pickers */}
      {scopes.includes('selected_departments') && (
        <SearchableTargetPicker
          title="Departments"
          items={(options?.departments ?? []).map((d) => ({ id: d.name, label: d.name }))}
          selectedIds={targets.departments ?? []}
          onToggle={(id) => toggleTarget('departments', id)}
        />
      )}

      {scopes.includes('selected_grades') && (
        <SearchableTargetPicker
          title="Grades"
          items={(options?.grades ?? []).map((g) => ({
            id: g,
            label: formatAttendanceGrade(g),
          }))}
          selectedIds={targets.grades ?? []}
          onToggle={(id) => toggleTarget('grades', id)}
        />
      )}

      {scopes.includes('selected_sections') && (
        <SearchableTargetPicker
          title="Grade & Sections"
          items={(options?.sections ?? []).map((s) => ({
            id: s.key,
            label: `${formatAttendanceGrade(s.grade)} - ${s.section}`,
          }))}
          selectedIds={targets.sections ?? []}
          onToggle={(id) => toggleTarget('sections', id)}
        />
      )}

      {scopes.includes('selected_students') && (
        <SearchableTargetPicker
          title="Students"
          items={(options?.students ?? []).map((st) => ({
            id: st.id,
            label: st.name,
            sub: `${formatAttendanceGrade(st.class)}-${st.section}`,
          }))}
          selectedIds={targets.studentIds ?? []}
          onToggle={(id) => toggleTarget('studentIds', id)}
        />
      )}

      {scopes.includes('selected_parents') && (
        <SearchableTargetPicker
          title="Parents"
          items={(options?.parents ?? []).map((p) => ({
            id: p.id,
            label: p.name,
            sub: p.email || p.phone,
          }))}
          selectedIds={targets.parentIds ?? []}
          onToggle={(id) => toggleTarget('parentIds', id)}
        />
      )}

      {scopes.includes('selected_staff') && (
        <SearchableTargetPicker
          title="Staff Members"
          items={(options?.staff ?? []).map((st) => ({
            id: st.id,
            label: st.name,
            sub: st.department || st.designation,
          }))}
          selectedIds={targets.staffIds ?? []}
          onToggle={(id) => toggleTarget('staffIds', id)}
        />
      )}

      {scopes.includes('individual_users') && (
        <SearchableTargetPicker
          title="Users"
          items={(options?.users ?? []).map((u) => ({
            id: u.id,
            label: u.name,
            sub: `${u.role}${u.department ? ` · ${u.department}` : ''}`,
          }))}
          selectedIds={targets.userIds ?? []}
          onToggle={(id) => toggleTarget('userIds', id)}
        />
      )}

      {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
    </div>
  )
}
