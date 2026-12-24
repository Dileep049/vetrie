import * as React from 'react'
import { cn } from '@/utils/cn'

export type LabelProps = React.LabelHTMLAttributes<HTMLLabelElement>

const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  ({ className, ...props }, ref) => (
    <label
      ref={ref}
      className={cn(
        'block text-xs font-bold uppercase tracking-wide text-[var(--color-foreground)] mb-1',
        className,
      )}
      {...props}
    />
  ),
)
Label.displayName = 'Label'

export { Label }
