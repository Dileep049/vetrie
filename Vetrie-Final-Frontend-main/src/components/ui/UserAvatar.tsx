import { useEffect, useState } from 'react'
import { cn } from '@/utils/cn'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { getAvatarInitials } from './uiUtils'

export type UserAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

export interface UserAvatarProps {
  avatarUrl?: string | null
  firstName?: string | null
  lastName?: string | null
  name?: string | null
  alt?: string
  size?: UserAvatarSize
  className?: string
  fallbackClassName?: string
}

const SIZE_CLASSES: Record<UserAvatarSize, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
}

export function UserAvatar({
  avatarUrl,
  firstName,
  lastName,
  name,
  alt,
  size = 'md',
  className,
  fallbackClassName,
}: UserAvatarProps) {
  const resolvedSrc = resolveUploadUrl(avatarUrl)
  const [imgError, setImgError] = useState(false)

  useEffect(() => {
    setImgError(false)
  }, [resolvedSrc])

  const initials = getAvatarInitials(firstName, lastName, name)
  const displayAlt =
    alt || [firstName?.trim(), lastName?.trim()].filter(Boolean).join(' ') || name?.trim() || 'User avatar'

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--color-primary)]/10 font-semibold text-[var(--color-primary)] select-none',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {resolvedSrc && !imgError ? (
        <img
          src={resolvedSrc}
          alt={displayAlt}
          onError={() => setImgError(true)}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        <span className={cn('leading-none', fallbackClassName)}>{initials}</span>
      )}
    </span>
  )
}
