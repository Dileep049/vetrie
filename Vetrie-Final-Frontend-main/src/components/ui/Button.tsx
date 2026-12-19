import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/utils/cn'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none active:scale-[0.98]',
  {
    variants: {
      variant: {
        default:
          'bg-gradient-to-r from-[#061D35] via-[#082B4C] to-[#008C95] text-white shadow-[0_8px_20px_-8px_rgba(8,43,76,0.55)] hover:brightness-110 hover:-translate-y-0.5 hover:shadow-[0_12px_26px_-8px_rgba(0,201,210,0.48)]',
        secondary:
          'bg-[#082B4C] text-white shadow-sm hover:bg-[#061D35] hover:-translate-y-0.5',
        outline:
          'border border-[#C9DFEE] bg-white text-[#0B1F3A] shadow-2xs hover:bg-[#EDF6FA] hover:border-[#008C95]/60',
        ghost:
          'text-[#0B1F3A] hover:bg-[#E4F2F8] hover:text-[#008C95]',
        destructive:
          'bg-gradient-to-r from-rose-600 to-red-500 text-white shadow-sm hover:brightness-105 hover:-translate-y-0.5',
        link: 'text-[var(--color-secondary)] underline-offset-4 hover:text-[var(--color-primary)] hover:underline p-0 h-auto',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8.5 rounded-lg px-3 text-xs',
        lg: 'h-12 rounded-xl px-6 text-base',
        icon: 'h-10 w-10',
        'icon-sm': 'h-8.5 w-8.5 rounded-lg',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  isLoading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, isLoading, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <>
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span>Loading...</span>
          </>
        ) : (
          children
        )}
      </Comp>
    )
  },
)
Button.displayName = 'Button'

export { Button, buttonVariants }
