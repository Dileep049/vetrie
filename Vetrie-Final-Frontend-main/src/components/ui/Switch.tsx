import * as React from 'react'
import * as SwitchPrimitives from '@radix-ui/react-switch'
import { cn } from '@/utils/cn'

const Switch = React.forwardRef<
  React.ComponentRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root> & { label?: string }
>(({ className, label, id, ...props }, ref) => {
  const switchId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined)

  const switchEl = (
    <SwitchPrimitives.Root
      className={cn(
        'peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'data-[state=checked]:bg-[var(--color-primary)] data-[state=unchecked]:bg-[var(--color-border)]',
        className,
      )}
      id={switchId}
      {...props}
      ref={ref}
    >
      <SwitchPrimitives.Thumb
        className={cn(
          'pointer-events-none block h-5 w-5 rounded-full bg-white shadow-lg ring-0 transition-transform',
          'data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0',
        )}
      />
    </SwitchPrimitives.Root>
  )

  if (label) {
    return (
      <div className="flex items-center gap-3">
        {switchEl}
        <label htmlFor={switchId} className="text-sm text-[var(--color-foreground)] cursor-pointer select-none">
          {label}
        </label>
      </div>
    )
  }

  return switchEl
})
Switch.displayName = SwitchPrimitives.Root.displayName

export { Switch }
