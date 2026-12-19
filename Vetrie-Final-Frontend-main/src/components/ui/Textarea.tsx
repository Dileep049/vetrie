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
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#082B4C]"
          >
            {labelIcon ?? <FieldLabelIcon label={label} />}
            <span>{label}</span>
            {props.required && <span className="text-[var(--color-danger)]">*</span>}
          </label>
        )}
        <textarea
          id={textareaId}
          className={cn(
            'flex min-h-[96px] w-full rounded-xl border border-[#C9DFEE] bg-white px-3.5 py-2.5 text-sm text-[#0B1F3A] shadow-[0_2px_8px_-4px_rgba(8,43,76,0.08)] transition-all duration-200 resize-y',
            'placeholder:text-[#748CA3]',
            'hover:border-[#7CCBDA]',
            'focus:outline-none focus:border-[#00C9D2] focus:ring-4 focus:ring-[#00C9D2]/20',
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
