import * as React from 'react'
import * as PopoverPrimitive from '@radix-ui/react-popover'
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react'
import { cn } from '@/utils/cn'
import { FieldLabelIcon } from './fieldLabelIcon'

export interface SearchableComboboxOption<T = unknown> {
  value: string
  label: string
  subtitle?: string
  badge?: string
  icon?: React.ReactNode
  keywords?: string
  disabled?: boolean
  data?: T
}

export interface SearchableComboboxProps<T = unknown> {
  label?: string
  labelIcon?: React.ReactNode
  required?: boolean
  error?: string
  value?: string
  displayValue?: string
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  disabled?: boolean
  isLoading?: boolean
  options: SearchableComboboxOption<T>[]
  searchQuery?: string
  onSearchChange?: (query: string) => void
  onSelect: (option: SearchableComboboxOption<T>) => void
  pinnedHeader?: React.ReactNode
  pinnedFooter?: React.ReactNode
  clearable?: boolean
  onClear?: () => void
  className?: string
  buttonClassName?: string
}

export function SearchableCombobox<T = unknown>({
  label,
  labelIcon,
  required,
  error,
  value,
  displayValue,
  placeholder = 'Select an option...',
  searchPlaceholder = 'Search...',
  emptyMessage = 'No matching options found',
  disabled = false,
  isLoading = false,
  options,
  searchQuery,
  onSearchChange,
  onSelect,
  pinnedHeader,
  pinnedFooter,
  clearable = false,
  onClear,
  className,
  buttonClassName,
}: SearchableComboboxProps<T>) {
  const [open, setOpen] = React.useState(false)
  const [internalQuery, setInternalQuery] = React.useState('')

  const controlledSearch = onSearchChange !== undefined
  const activeQuery = controlledSearch ? (searchQuery ?? '') : internalQuery

  const setQuery = (next: string) => {
    if (controlledSearch) {
      onSearchChange?.(next)
    } else {
      setInternalQuery(next)
    }
  }

  const selectedOption = React.useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value],
  )

  const filteredOptions = React.useMemo(() => {
    if (controlledSearch || !activeQuery.trim()) return options
    const q = activeQuery.trim().toLowerCase()
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(q)) ||
        (opt.keywords && opt.keywords.toLowerCase().includes(q)) ||
        (opt.badge && opt.badge.toLowerCase().includes(q)),
    )
  }, [options, activeQuery, controlledSearch])

  const shownLabel = displayValue || selectedOption?.label || value || ''

  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--color-foreground)]">
          {labelIcon ?? <FieldLabelIcon label={label} />}
          <span>{label}</span>
          {required && <span className="text-[var(--color-danger)]">*</span>}
        </label>
      )}

      <PopoverPrimitive.Root
        open={open}
        onOpenChange={(nextOpen) => {
          if (disabled) return
          setOpen(nextOpen)
          if (!nextOpen && !controlledSearch) {
            setInternalQuery('')
          }
        }}
      >
        <PopoverPrimitive.Trigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-expanded={open}
            className={cn(
              'flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-[var(--color-input)] bg-[var(--color-card)] px-3.5 py-2 text-left text-sm text-[var(--color-foreground)] shadow-[var(--shadow-sm)] transition-all duration-200',
              'hover:border-[var(--color-primary-border)]',
              'focus:outline-none focus:border-[var(--color-primary)] focus:ring-4 focus:ring-[var(--color-primary-soft)]',
              'disabled:cursor-not-allowed disabled:opacity-50',
              error && 'border-[var(--color-danger)]',
              buttonClassName,
            )}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
              {selectedOption?.icon && (
                <span className="shrink-0">{selectedOption.icon}</span>
              )}
              <span className={cn('truncate', !shownLabel && 'text-[var(--color-muted)]')}>
                {shownLabel || placeholder}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {clearable && shownLabel && !disabled && onClear && (
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label="Clear selection"
                  onClick={(e) => {
                    e.stopPropagation()
                    onClear()
                  }}
                  className="rounded-full p-0.5 text-[var(--color-muted)] hover:bg-[var(--color-border)]/40 hover:text-[var(--color-foreground)]"
                >
                  <X className="h-3.5 w-3.5" />
                </span>
              )}
              <ChevronDown className="h-4 w-4 text-[#647D98]" />
            </span>
          </button>
        </PopoverPrimitive.Trigger>

        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            sideOffset={6}
            align="start"
            collisionPadding={12}
            className={cn(
              'z-[90] w-[var(--radix-popover-trigger-width)] min-w-[260px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)] shadow-[var(--shadow-lg)]',
              'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
            )}
          >
            {/* Sticky search box */}
            <div className="border-b border-[var(--color-border)] p-2">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--color-muted)]" />
                <input
                  type="text"
                  value={activeQuery}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation()
                      setOpen(false)
                    }
                  }}
                  placeholder={searchPlaceholder}
                  autoFocus
                  className="h-8 w-full rounded-lg border border-[var(--color-border)] bg-[#F7FBFE] pl-8 pr-7 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted)] focus:border-[var(--color-primary)] focus:outline-none"
                />
                {activeQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setQuery('')}
                    className="absolute right-2 rounded p-0.5 text-[var(--color-muted)] hover:text-[var(--color-foreground)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              {pinnedHeader && <div className="mt-2">{pinnedHeader}</div>}
            </div>

            {/* Options list */}
            <div
              onWheel={(e) => e.stopPropagation()}
              className="max-h-60 overflow-y-auto p-1.5"
            >
              {isLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-[var(--color-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                  <span>Loading options...</span>
                </div>
              ) : filteredOptions.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-[var(--color-muted)]">
                  {emptyMessage}
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => {
                        onSelect(opt)
                        setOpen(false)
                      }}
                      className={cn(
                        'flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors',
                        isSelected
                          ? 'bg-[#E6F7F9] text-[#082B4C] font-medium'
                          : 'hover:bg-[var(--color-primary-soft)] text-[var(--color-foreground)]',
                        opt.disabled && 'opacity-50 cursor-not-allowed',
                      )}
                    >
                      <span className="flex min-w-0 flex-1 items-start gap-2">
                        {opt.icon && <span className="mt-0.5 shrink-0">{opt.icon}</span>}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{opt.label}</span>
                          {opt.subtitle && (
                            <span className="block truncate text-[11px] text-[var(--color-muted)]">
                              {opt.subtitle}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 pt-0.5">
                        {opt.badge && (
                          <span className="rounded-full border border-[#CBE0EE] bg-white px-2 py-0.5 text-[10px] font-medium text-[#082B4C]">
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && <Check className="h-4 w-4 text-teal-600" />}
                      </span>
                    </button>
                  )
                })
              )}
            </div>

            {pinnedFooter && (
              <div
                onClick={() => setOpen(false)}
                className="border-t border-[var(--color-border)] bg-[#F8FCFF] p-1.5"
              >
                {pinnedFooter}
              </div>
            )}
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>

      {error && <p className="text-xs font-medium text-[var(--color-danger)]">{error}</p>}
    </div>
  )
}
