import { cva } from 'class-variance-authority'

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]',
        secondary: 'border-[var(--color-secondary-border)] bg-[var(--color-secondary-soft)] text-[var(--color-secondary)]',
        success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        warning: 'border-amber-200 bg-amber-50 text-amber-700',
        danger: 'border-rose-200 bg-rose-50 text-rose-700',
        outline: 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none active:scale-[0.98]',
  {
    variants: {
      variant: {
        default:
          '[background:var(--color-brand-gradient-r)] text-[var(--color-primary-foreground)] shadow-[0_8px_20px_-8px_var(--color-secondary-shadow)] hover:brightness-110 hover:-translate-y-0.5 hover:shadow-[0_12px_26px_-8px_var(--color-primary-glow)]',
        secondary:
          'bg-[var(--color-secondary)] text-[var(--color-secondary-foreground)] shadow-sm hover:bg-[var(--color-secondary-hover)] hover:-translate-y-0.5',
        outline:
          'border border-[var(--color-input)] bg-[var(--color-card)] text-[var(--color-foreground)] shadow-2xs hover:bg-[var(--color-primary-soft)] hover:border-[var(--color-primary-border)]',
        ghost:
          'text-[var(--color-foreground)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-primary)]',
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
