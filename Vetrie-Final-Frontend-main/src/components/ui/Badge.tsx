import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/utils/cn'

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-[var(--color-primary)]/15 text-[var(--color-secondary)]',
        secondary: 'border-transparent bg-[var(--color-secondary)]/15 text-[var(--color-secondary)]',
        success: 'border-transparent bg-[var(--color-success)]/15 text-[var(--color-success)]',
        warning: 'border-transparent bg-[var(--color-warning)]/15 text-[var(--color-warning)]',
        danger: 'border-transparent bg-[var(--color-danger)]/15 text-[var(--color-danger)]',
        outline: 'border-[var(--color-border)] text-[var(--color-foreground)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
