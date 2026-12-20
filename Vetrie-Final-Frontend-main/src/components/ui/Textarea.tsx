import * as React from 'react'
import { cn } from '@/utils/cn'
import { FieldLabelIcon } from './fieldLabelIcon'

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  labelIcon?: React.ReactNode
  error?: string
  hint?: string
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, labelIcon, error, hint, id, ...props }, ref) => {
    const textareaId = id ?? label?.toLowerCase().replace(/\s+/g, '-')

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={textareaId}
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--color-foreground)]"
          >
            {labelIcon ?? <FieldLabelIcon label={label} />}
            <span>{label}</span>
            {props.required && <span className="text-[var(--color-danger)]">*</span>}
          </label>
        )}
        <textarea
          id={textareaId}
          className={cn(
            'flex min-h-[96px] w-full rounded-xl border border-[var(--color-input)] bg-[var(--color-card)] px-3.5 py-2.5 text-sm text-[var(--color-foreground)] shadow-[var(--shadow-sm)] transition-all duration-200 resize-y',
            'placeholder:text-[var(--color-muted-foreground)]',
            'hover:border-[var(--color-primary-border)]',
            'focus:outline-none focus:border-[var(--color-primary)] focus:ring-4 focus:ring-[var(--color-primary-soft)]',
            'disabled:cursor-not-allowed disabled:opacity-50',
            error && 'border-[var(--color-danger)] focus:border-[var(--color-danger)] focus:ring-[var(--color-danger)]/15',
            className,
          )}
          ref={ref}
          aria-invalid={!!error}
          {...props}
        />
        {error && <p className="text-xs font-medium text-[var(--color-danger)]" role="alert">{error}</p>}
        {hint && !error && <p className="text-xs text-[#52677D]">{hint}</p>}
      </div>
    )
  },
)
Textarea.displayName = 'Textarea'

export { Textarea }
