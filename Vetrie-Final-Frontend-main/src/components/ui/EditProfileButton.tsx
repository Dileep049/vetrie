import type { ButtonHTMLAttributes } from 'react'
import { Pencil } from 'lucide-react'
import { cn } from '@/utils/cn'

export interface EditProfileButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label?: string
  size?: 'sm' | 'md'
}

export function EditProfileButton({
  label = 'Edit Profile',
  size = 'md',
  className,
  style,
  type = 'button',
  ...props
}: EditProfileButtonProps) {
  return (
    <button
      type={type}
      style={{
        background:
          'linear-gradient(135deg, var(--color-tertiary-deep, #061D35) 0%, var(--color-secondary, #082B4C) 42%, var(--color-primary, #008C95) 100%)',
        ...style,
      }}
      className={cn(
        'group inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-white/95 font-semibold text-white',
        'shadow-[0_10px_24px_-6px_rgba(6,29,53,0.52),inset_0_1px_0_rgba(255,255,255,0.22)]',
        'transition-all duration-200 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-[0_14px_28px_-6px_rgba(6,29,53,0.6)]',
        'active:translate-y-0 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-secondary)]',
        'disabled:pointer-events-none disabled:opacity-60',
        size === 'sm' ? 'h-9 px-4 text-xs sm:text-sm' : 'h-10 px-5 text-sm',
        className,
      )}
      {...props}
    >
      <Pencil className="h-4 w-4 shrink-0 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)] transition-transform duration-200 group-hover:rotate-[-8deg]" />
      <span className="whitespace-nowrap text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
        {label}
      </span>
    </button>
  )
}
