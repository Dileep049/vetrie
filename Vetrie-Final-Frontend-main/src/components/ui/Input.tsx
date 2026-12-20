import * as React from 'react'
import { cn } from '@/utils/cn'
import { FieldLabelIcon } from './fieldLabelIcon'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  labelIcon?: React.ReactNode
  error?: string
  hint?: string
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, label, labelIcon, error, hint, leftIcon, rightIcon, id, ...props }, ref) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-')

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--color-foreground)]"
          >
            {labelIcon ?? <FieldLabelIcon label={label} />}
            <span>{label}</span>
            {props.required && <span className="text-[var(--color-danger)]">*</span>}
          </label>
        )}
        <div className="group relative">
          {leftIcon && (
            <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-primary)] transition-colors group-focus-within:text-[var(--color-secondary)]">
              {leftIcon}
            </div>
          )}
          <input
            type={type}
            id={inputId}
            className={cn(
              'flex h-10 w-full rounded-xl border border-[var(--color-input)] bg-[var(--color-card)] px-3.5 py-2 text-sm text-[var(--color-foreground)] shadow-[var(--shadow-sm)] transition-all duration-200',
              'placeholder:text-[var(--color-muted-foreground)]',
              'hover:border-[var(--color-primary-border)]',
              'focus:outline-none focus:border-[var(--color-primary)] focus:ring-4 focus:ring-[var(--color-primary-soft)]',
              'disabled:cursor-not-allowed disabled:opacity-50',
              leftIcon && 'pl-10',
              rightIcon && 'pr-10',
              error && 'border-[var(--color-danger)] focus:border-[var(--color-danger)] focus:ring-[var(--color-danger)]/15',
              className,
            )}
            ref={ref}
            aria-invalid={!!error}
            aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[#647D98]">
              {rightIcon}
            </div>
          )}
        </div>
        {error && (
          <p id={`${inputId}-error`} className="text-xs font-medium text-[var(--color-danger)]" role="alert">
            {error}
          </p>
        )}
        {hint && !error && (
          <p id={`${inputId}-hint`} className="text-xs text-[#52677D]">
            {hint}
          </p>
        )}
      </div>
    )
  },
)
Input.displayName = 'Input'

export { Input }
