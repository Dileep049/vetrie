import type { FormEvent } from 'react'
import {
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  Badge,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'
import { cn } from '@/utils/cn'

export interface SearchFieldConfig {
  value: string
  label: string
  placeholder: string
  icon: LucideIcon
  inputType: 'text' | 'date' | 'email' | 'tel' | 'select'
  selectOptions?: Array<{ value: string; label: string }>
}

export interface DropdownFilterConfig {
  key: string
  label: string
  allLabel: string
  value: string
  options: Array<{ value: string; label: string }>
  onChange: (value: string) => void
  disabled?: boolean
}

interface AdvancedSearchFiltersProps {
  title?: string
  searchFields: SearchFieldConfig[]
  searchBy: string
  searchValue: string
  onSearchByChange: (value: string) => void
  onSearchValueChange: (value: string) => void
  filters: DropdownFilterConfig[]
  onSubmit: () => void
  onClear: () => void
  isFetching?: boolean
  totalRecords?: number
  activeFilterCount?: number
}

/**
 * Reusable Advanced Search & Filters card with light-cyan gradient surface,
 * icon-rich Search By selector, dynamic input control, cascading dropdown filters,
 * and gradient Search / Clear controls.
 */
export function AdvancedSearchFilters({
  title = 'Advanced Search & Filters',
  searchFields,
  searchBy,
  searchValue,
  onSearchByChange,
  onSearchValueChange,
  filters,
  onSubmit,
  onClear,
  isFetching = false,
  totalRecords,
  activeFilterCount = 0,
}: AdvancedSearchFiltersProps) {
  const activeField = searchFields.find((f) => f.value === searchBy) ?? searchFields[0]
  const ActiveFieldIcon = activeField.icon

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit()
  }

  return (
    <section
      aria-label={title}
      className="relative overflow-hidden rounded-2xl border border-[#B5E2EC] bg-gradient-to-br from-[#F4FBFE] via-[#ECFAFD] to-[#E2F4FB] p-4 shadow-[0_12px_32px_-12px_rgba(8,43,76,0.14)] sm:p-5"
    >
      {/* Decorative teal waves in top-right corner */}
      <svg
        aria-hidden="true"
        viewBox="0 0 320 120"
        className="pointer-events-none absolute right-0 top-0 h-28 w-72 opacity-25"
      >
        <path d="M80,0 C130,55 215,35 320,90 L320,0 Z" fill="#00C9D2" />
        <path d="M150,0 C205,40 265,25 320,62 L320,0 Z" fill="#008C95" />
      </svg>

      <div className="relative z-10 space-y-4">
        {/* Heading Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#082B4C] to-[#008C95] text-white shadow-sm">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3A] sm:text-base">{title}</h2>
              <p className="text-xs text-[#52677D]">
                Search across the entire database by specific field or combine dropdown filters.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeFilterCount > 0 && (
              <Badge variant="default" className="text-xs">
                {activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''} active
              </Badge>
            )}
            {typeof totalRecords === 'number' && (
              <Badge variant="secondary" className="bg-white/90 text-xs font-semibold text-[#082B4C]">
                {totalRecords} record{totalRecords === 1 ? '' : 's'}
              </Badge>
            )}
          </div>
        </div>

        {/* Controls Form */}
        <form
          onSubmit={handleFormSubmit}
          className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:flex xl:flex-wrap xl:items-end"
        >
          {/* Search By Dropdown */}
          <div className="w-full space-y-1.5 xl:w-[175px] xl:shrink-0">
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#082B4C]">
              <ActiveFieldIcon className="h-3.5 w-3.5 text-[#008C95]" />
              <span>Search By</span>
            </label>
            <Select value={searchBy} onValueChange={onSearchByChange}>
              <SelectTrigger className="bg-white">
                <SelectValue>
                  <span className="flex items-center gap-2 truncate">
                    <ActiveFieldIcon className="h-3.5 w-3.5 shrink-0 text-[#008C95]" />
                    <span className="truncate">{activeField.label}</span>
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {searchFields.map((field) => {
                  const FieldIcon = field.icon
                  return (
                    <SelectItem
                      key={field.value}
                      value={field.value}
                      className="data-[state=checked]:bg-[#E2F6F8] data-[state=checked]:font-semibold data-[state=checked]:text-[#082B4C]"
                    >
                      <span className="flex items-center gap-2">
                        <FieldIcon className="h-3.5 w-3.5 shrink-0 text-[#008C95]" />
                        <span>{field.label}</span>
                      </span>
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Dynamic Search Input */}
          <div className="w-full space-y-1.5 md:col-span-2 lg:col-span-2 xl:min-w-[170px] xl:flex-1">
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#082B4C]">
              <Search className="h-3.5 w-3.5 text-[#008C95]" />
              <span>{activeField.value === 'all' ? 'Search Keyword' : activeField.label}</span>
            </label>

            {activeField.inputType === 'select' && activeField.selectOptions ? (
              <Select
                value={searchValue || '__empty__'}
                onValueChange={(v) => onSearchValueChange(v === '__empty__' ? '' : v)}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder={activeField.placeholder} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__empty__">{activeField.placeholder}</SelectItem>
                  {activeField.selectOptions.map((opt) => (
                    <SelectItem
                      key={opt.value}
                      value={opt.value}
                      className="data-[state=checked]:bg-[#E2F6F8] data-[state=checked]:font-semibold data-[state=checked]:text-[#082B4C]"
                    >
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="group relative">
                <ActiveFieldIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#008C95]" />
                <input
                  type={activeField.inputType}
                  value={searchValue}
                  onChange={(e) => onSearchValueChange(e.target.value)}
                  placeholder={activeField.placeholder}
                  aria-label={activeField.label}
                  className={cn(
                    'flex h-10 w-full rounded-xl border border-[#C9DFEE] bg-white pl-10 pr-9 py-2 text-sm text-[#0B1F3A] shadow-[0_2px_8px_-4px_rgba(8,43,76,0.08)] transition-all duration-200',
                    'placeholder:text-[#748CA3] hover:border-[#7CCBDA]',
                    'focus:outline-none focus:border-[#00C9D2] focus:ring-4 focus:ring-[#00C9D2]/20',
                  )}
                />
                {searchValue && activeField.inputType !== 'date' && (
                  <button
                    type="button"
                    onClick={() => onSearchValueChange('')}
                    aria-label="Clear search input"
                    className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#EDF6FA] text-[#52677D] hover:bg-[#D5E6F2] hover:text-[#082B4C]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Dynamic Filter Dropdowns */}
          {filters.map((f) => (
            <div key={f.key} className="w-full space-y-1.5 xl:w-[134px] xl:shrink-0">
              <label className="block text-xs font-bold uppercase tracking-wide text-[#082B4C]">
                {f.label}
              </label>
              <Select
                value={f.value}
                onValueChange={f.onChange}
                disabled={f.disabled}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder={f.allLabel} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    value="all"
                    className="data-[state=checked]:bg-[#E2F6F8] data-[state=checked]:font-semibold data-[state=checked]:text-[#082B4C]"
                  >
                    {f.allLabel}
                  </SelectItem>
                  {f.options.map((opt) => (
                    <SelectItem
                      key={opt.value}
                      value={opt.value}
                      className="data-[state=checked]:bg-[#E2F6F8] data-[state=checked]:font-semibold data-[state=checked]:text-[#082B4C]"
                    >
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}

          {/* Search & Clear Buttons */}
          <div className="flex w-full flex-col gap-2 sm:flex-row xl:w-auto xl:shrink-0">
            <Button
              type="submit"
              disabled={isFetching}
              className="h-10 w-full rounded-xl bg-gradient-to-r from-[#082B4C] via-[#07547B] to-[#008C95] px-4 font-semibold text-white shadow-[0_8px_18px_-6px_rgba(8,43,76,0.45)] transition-all hover:brightness-110 sm:flex-1 xl:w-auto"
            >
              {isFetching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              <span>Search</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={onClear}
              className="h-10 w-full rounded-xl border-[#8EDBE3] bg-white px-4 font-semibold text-[#082B4C] transition-all hover:border-[#008C95] hover:bg-[#E6F7FA] sm:flex-1 xl:w-auto"
            >
              <RotateCcw className="h-4 w-4 text-[#008C95]" />
              <span>Clear Filters</span>
            </Button>
          </div>
        </form>
      </div>
    </section>
  )
}
