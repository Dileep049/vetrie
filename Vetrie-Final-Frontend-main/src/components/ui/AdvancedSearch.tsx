import type { FormEvent } from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'
import {
  Check,
  ChevronDown,
  Loader2,
  RotateCcw,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'
import { cn } from '@/utils/cn'

export interface AdvancedSearchField {
  value: string
  label: string
  placeholder: string
  icon: LucideIcon
  inputType: 'text' | 'date' | 'email' | 'tel' | 'select'
  selectOptions?: Array<{ value: string; label: string }>
}

export interface AdvancedSearchProps {
  fields: AdvancedSearchField[]
  searchBy: string
  searchValue: string
  onSearchByChange: (fieldKey: string) => void
  onSearchValueChange: (value: string) => void
  onSearch: () => void
  onReset: () => void
  isFetching?: boolean
  className?: string
  valueLabel?: string
}

/**
 * Reusable field-based horizontal search bar matching the Vetriea reference layout:
 * [Search by v] [Enter value] [Search] [Reset]
 * Designed to pair inline with status filter, Columns, and Export in DataTable toolbars.
 */
export function AdvancedSearch({
  fields,
  searchBy,
  searchValue,
  onSearchByChange,
  onSearchValueChange,
  onSearch,
  onReset,
  isFetching = false,
  className,
  valueLabel,
}: AdvancedSearchProps) {
  const activeField = fields.find((f) => f.value === searchBy) ?? fields[0]
  const ActiveIcon = activeField.icon

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    onSearch()
  }

  const resolvedValueLabel =
    valueLabel ??
    (activeField.inputType === 'date'
      ? `Select ${activeField.label}`
      : activeField.inputType === 'select'
        ? `Select ${activeField.label}`
        : 'Enter value')

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        'flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-end',
        className,
      )}
    >
      {/* Search by dropdown with icon options and right checkmark */}
      <div className="w-full space-y-1 sm:w-[178px] sm:shrink-0">
        <label className="block text-xs font-semibold text-[var(--color-foreground)]">
          Search by
        </label>
        <SelectPrimitive.Root value={searchBy} onValueChange={onSearchByChange}>
          <SelectPrimitive.Trigger
            aria-label="Search by field"
            className={cn(
              'flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--color-input)] bg-[var(--color-card)] px-3 text-sm font-medium text-[var(--color-foreground)] shadow-[var(--shadow-sm)] transition-all duration-200',
              'hover:border-[var(--color-primary-border)]',
              'focus:outline-none focus:border-[var(--color-primary)] focus:ring-4 focus:ring-[var(--color-primary-soft)]',
              'data-[state=open]:border-[var(--color-primary)] data-[state=open]:ring-4 data-[state=open]:ring-[var(--color-primary-soft)]',
            )}
          >
            <span className="flex min-w-0 items-center gap-2 truncate">
              <ActiveIcon className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
              <SelectPrimitive.Value>
                <span className="truncate">{activeField.label}</span>
              </SelectPrimitive.Value>
            </span>
            <SelectPrimitive.Icon asChild>
              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--color-muted)] transition-transform duration-200" />
            </SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>

          <SelectPrimitive.Portal>
            <SelectPrimitive.Content
              position="popper"
              sideOffset={6}
              className={cn(
                'relative z-[80] max-h-80 min-w-[220px] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-1.5 text-[var(--color-foreground)] shadow-[var(--shadow-lg)]',
                'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
                'data-[side=bottom]:translate-y-0.5 data-[side=top]:-translate-y-0.5',
              )}
            >
              <SelectPrimitive.Viewport className="max-h-72 space-y-0.5 p-0.5">
                {fields.map((field) => {
                  const OptionIcon = field.icon
                  return (
                    <SelectPrimitive.Item
                      key={field.value}
                      value={field.value}
                      className={cn(
                        'relative flex w-full cursor-pointer select-none items-center justify-between gap-2.5 rounded-xl py-2 pl-3 pr-9 text-sm outline-none transition-colors duration-150',
                        'hover:bg-[var(--color-surface-subtle)] focus:bg-[var(--color-primary-soft)]',
                        'data-[state=checked]:bg-[var(--color-primary-soft)] data-[state=checked]:font-semibold data-[state=checked]:text-[var(--color-foreground)]',
                      )}
                    >
                      <SelectPrimitive.ItemText>
                        <span className="flex items-center gap-2.5">
                          <OptionIcon className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                          <span>{field.label}</span>
                        </span>
                      </SelectPrimitive.ItemText>
                      <SelectPrimitive.ItemIndicator className="absolute right-3 flex h-4 w-4 items-center justify-center text-[var(--color-primary)]">
                        <Check className="h-4 w-4 stroke-[2.5]" />
                      </SelectPrimitive.ItemIndicator>
                    </SelectPrimitive.Item>
                  )
                })}
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
      </div>

      {/* Dynamic Enter Value Input */}
      <div className="w-full space-y-1 sm:min-w-[195px] sm:flex-1 sm:max-w-[260px]">
        <label className="block text-xs font-semibold text-[var(--color-foreground)]">
          {resolvedValueLabel}
        </label>

        {activeField.inputType === 'select' ? (
          <Select
            value={searchValue || '__empty__'}
            onValueChange={(v) => onSearchValueChange(v === '__empty__' ? '' : v)}
          >
            <SelectTrigger aria-label={activeField.label}>
              <SelectValue placeholder={activeField.placeholder} />
            </SelectTrigger>
            <SelectContent className="z-[80] max-h-72">
              <SelectItem value="__empty__">{activeField.placeholder}</SelectItem>
              {(activeField.selectOptions ?? []).map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <div className="relative">
            <input
              type={activeField.inputType}
              value={searchValue}
              onChange={(e) => onSearchValueChange(e.target.value)}
              placeholder={activeField.placeholder}
              aria-label={activeField.label}
              className={cn(
                'flex h-10 w-full rounded-xl border border-[var(--color-input)] bg-[var(--color-card)] px-3.5 py-2 text-sm text-[var(--color-foreground)] shadow-[var(--shadow-sm)] transition-all duration-200',
                'placeholder:text-[var(--color-muted)] hover:border-[var(--color-primary-border)]',
                'focus:outline-none focus:border-[var(--color-primary)] focus:ring-4 focus:ring-[var(--color-primary-soft)]',
                searchValue && activeField.inputType !== 'date' && 'pr-8',
              )}
            />
            {searchValue && activeField.inputType !== 'date' && (
              <button
                type="button"
                onClick={() => onSearchValueChange('')}
                aria-label="Clear search value"
                className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[var(--color-surface-subtle)] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-primary)]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Search & Reset Action Buttons */}
      <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
        <Button
          type="submit"
          disabled={isFetching}
          className="h-10 flex-1 rounded-xl px-4 font-semibold sm:flex-initial"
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
          onClick={onReset}
          className="h-10 flex-1 rounded-xl px-3.5 font-semibold sm:flex-initial"
        >
          <RotateCcw className="h-4 w-4 text-[var(--color-muted)]" />
          <span>Reset</span>
        </Button>
      </div>
    </form>
  )
}
