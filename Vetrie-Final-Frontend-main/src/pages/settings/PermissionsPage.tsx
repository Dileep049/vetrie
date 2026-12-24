import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Key, Lock, Save } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAllRoles, useRoleMutations } from '@/features/access-control/hooks/useAccessControl'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { PermissionMatrix } from '@/features/access-control/components/PermissionMatrix'
import { SystemBadge } from '@/features/access-control/components/RoleBadge'
import { countPermissions } from '@/features/access-control/utils/permissionUtils'
import type { Role } from '@/types/auth'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Badge,
  PageLoader,
} from '@/components/ui'

export default function PermissionsPage() {
  const { user: currentUser } = useAuth()
  const tenantId = currentUser?.tenantId ?? 'tenant-001'
  const actor = currentUser
    ? { id: currentUser.id, name: `${currentUser.firstName} ${currentUser.lastName}` }
    : undefined

  const { data: roles = [], isLoading } = useAllRoles(tenantId)
  const { update } = useRoleMutations(actor)

  const [selectedRoleId, setSelectedRoleId] = useState<string>('')
  const [permissions, setPermissions] = useState<string[]>([])
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (roles.length > 0 && !selectedRoleId) {
      setSelectedRoleId(roles[0].id)
      setPermissions(roles[0].permissions)
    }
  }, [roles, selectedRoleId])

  const selectedRole = roles.find((r) => r.id === selectedRoleId) ?? roles[0]

  const handleRoleChange = (roleId: string) => {
    setSelectedRoleId(roleId)
    const role = roles.find((r) => r.id === roleId)
    if (role) {
      setPermissions(role.permissions)
      setDirty(false)
    }
  }

  if (isLoading) return <PageLoader />

  const activeRole = selectedRole ?? roles[0]
  if (!activeRole && roles.length === 0) {
    return (
      <div className="text-center py-16 text-[var(--color-muted)]">
        No roles available. Create roles first.
      </div>
    )
  }

  const role = activeRole!
  const currentPermissions = dirty ? permissions : role.permissions

  return (
    <div className="space-y-6">
      <PageHeader
        title="Permission Management"
        description="Dynamically configure module-level permissions for each role. No hardcoded access rules."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/settings/student-data-access">
                <Lock className="h-4 w-4 mr-1.5" />
                Student Data Access Security
              </Link>
            </Button>
            {dirty && (
              <Button
                isLoading={update.isPending}
                onClick={() => {
                  update.mutate(
                    { id: role.id, data: { permissions } },
                    { onSuccess: () => setDirty(false) },
                  )
                }}
              >
                <Save className="h-4 w-4 mr-2" />
                Save Permissions
              </Button>
            )}
          </div>
        }
      />

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                Permission Matrix
              </CardTitle>
              <CardDescription>
                Select a role and configure access across all {40} modules × 8 actions
              </CardDescription>
            </div>
            <div className="w-full sm:w-64">
              <Select
                value={selectedRoleId || role.id}
                onValueChange={handleRoleChange}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r: Role) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name} {r.isSystem ? '(System)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-3 mb-6 p-4 rounded-xl bg-[var(--color-border)]/20">
            <div>
              <p className="font-semibold">{role.name}</p>
              <p className="text-sm text-[var(--color-muted)]">{role.description}</p>
            </div>
            <SystemBadge isSystem={role.isSystem} />
            <Badge variant="secondary">
              {countPermissions(currentPermissions)} / 320 permissions
            </Badge>
          </div>

          <PermissionMatrix
            permissions={currentPermissions}
            onChange={(p) => {
              setPermissions(p)
              setDirty(true)
            }}
            readOnly={role.isSystem && role.slug === 'admin' && role.permissions.includes('*.*')}
          />
        </CardContent>
      </Card>
    </div>
  )
}
