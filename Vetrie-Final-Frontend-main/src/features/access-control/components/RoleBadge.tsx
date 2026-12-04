import { ROLE_LABELS, ROLE_COLORS } from '@/constants/roles'
import type { UserRole } from '@/types/auth'
import { Badge } from '@/components/ui'

export function RoleBadge({ role, label }: { role: UserRole; label?: string }) {
  return (
    <Badge
      style={{
        backgroundColor: `${ROLE_COLORS[role]}20`,
        color: ROLE_COLORS[role],
      }}
    >
      {label ?? ROLE_LABELS[role]}
    </Badge>
  )
}

export function SystemBadge({ isSystem }: { isSystem: boolean }) {
  if (!isSystem) return null
  return <Badge variant="outline" className="text-[10px]">System</Badge>
}
