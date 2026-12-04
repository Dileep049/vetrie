import { useState, useMemo, useCallback, useEffect } from 'react'
import { Search, CheckSquare, Square } from 'lucide-react'
import { MODULES, MODULE_LABELS, ALL_PERMISSION_ACTIONS, ACTION_LABELS } from '@/constants/modules'
import {
  permissionsToMatrix,
  matrixToPermissions,
} from '../utils/permissionUtils'
import { Input, Checkbox, Button } from '@/components/ui'
import { cn } from '@/utils/cn'

interface PermissionMatrixProps {
  permissions: string[]
  onChange: (permissions: string[]) => void
  readOnly?: boolean
  className?: string
}

export function PermissionMatrix({ permissions, onChange, readOnly, className }: PermissionMatrixProps) {
  const [search, setSearch] = useState('')
  const [matrix, setMatrix] = useState(() => permissionsToMatrix(permissions))

  useEffect(() => {
    setMatrix(permissionsToMatrix(permissions))
  }, [permissions])

  const filteredModules = useMemo(() => {
    if (!search.trim()) return MODULES
    const q = search.toLowerCase()
    return MODULES.filter(
      (m) => MODULE_LABELS[m]?.toLowerCase().includes(q) || m.toLowerCase().includes(q),
    )
  }, [search])

  const updateMatrix = useCallback(
    (newMatrix: Record<string, Record<string, boolean>>) => {
      setMatrix(newMatrix)
      onChange(matrixToPermissions(newMatrix))
    },
    [onChange],
  )

  const toggleCell = (module: string, action: string) => {
    if (readOnly) return
    const next = {
      ...matrix,
      [module]: { ...matrix[module], [action]: !matrix[module]?.[action] },
    }
    updateMatrix(next)
  }

  const toggleModuleRow = (module: string) => {
    if (readOnly) return
    const allChecked = ALL_PERMISSION_ACTIONS.every((a) => matrix[module]?.[a])
    const next = { ...matrix, [module]: {} as Record<string, boolean> }
    for (const action of ALL_PERMISSION_ACTIONS) {
      next[module][action] = !allChecked
    }
    updateMatrix(next)
  }

  const toggleActionColumn = (action: string) => {
    if (readOnly) return
    const allChecked = filteredModules.every((m) => matrix[m]?.[action])
    const next = { ...matrix }
    for (const module of filteredModules) {
      next[module] = { ...next[module], [action]: !allChecked }
    }
    updateMatrix(next)
  }

  const selectAll = () => {
    if (readOnly) return
    const next: Record<string, Record<string, boolean>> = {}
    for (const module of MODULES) {
      next[module] = {}
      for (const action of ALL_PERMISSION_ACTIONS) {
        next[module][action] = true
      }
    }
    updateMatrix(next)
  }

  const clearAll = () => {
    if (readOnly) return
    const next: Record<string, Record<string, boolean>> = {}
    for (const module of MODULES) {
      next[module] = {}
      for (const action of ALL_PERMISSION_ACTIONS) {
        next[module][action] = false
      }
    }
    updateMatrix(next)
  }

  const enabledCount = matrixToPermissions(matrix).length

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-xs">
          <Input
            placeholder="Search modules..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            className="h-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-[var(--color-muted)]">{enabledCount} permissions enabled</span>
          {!readOnly && (
            <>
              <Button variant="outline" size="sm" onClick={selectAll}>Select All</Button>
              <Button variant="outline" size="sm" onClick={clearAll}>Clear All</Button>
            </>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
        <table className="w-full text-sm">
          <thead className="bg-[var(--color-card)] border-b border-[var(--color-border)] sticky top-0 z-10">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-[var(--color-muted)] min-w-[180px]">
                Module
              </th>
              {ALL_PERMISSION_ACTIONS.map((action) => (
                <th key={action} className="px-2 py-3 text-center">
                  {!readOnly ? (
                    <button
                      type="button"
                      onClick={() => toggleActionColumn(action)}
                      className="text-xs font-semibold uppercase text-[var(--color-muted)] hover:text-[var(--color-foreground)] transition-colors"
                      title={`Toggle all ${ACTION_LABELS[action]}`}
                    >
                      {ACTION_LABELS[action]}
                    </button>
                  ) : (
                    <span className="text-xs font-semibold uppercase text-[var(--color-muted)]">
                      {ACTION_LABELS[action]}
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {filteredModules.map((module) => {
              const rowAll = ALL_PERMISSION_ACTIONS.every((a) => matrix[module]?.[a])
              const rowSome = ALL_PERMISSION_ACTIONS.some((a) => matrix[module]?.[a]) && !rowAll
              return (
                <tr key={module} className="hover:bg-[var(--color-border)]/20 transition-colors">
                  <td className="px-4 py-2.5">
                    {!readOnly ? (
                      <button
                        type="button"
                        onClick={() => toggleModuleRow(module)}
                        className="flex items-center gap-2 text-left hover:text-[var(--color-primary)] transition-colors"
                      >
                        {rowAll ? (
                          <CheckSquare className="h-4 w-4 text-[var(--color-primary)]" />
                        ) : rowSome ? (
                          <CheckSquare className="h-4 w-4 text-[var(--color-primary)] opacity-50" />
                        ) : (
                          <Square className="h-4 w-4 text-[var(--color-muted)]" />
                        )}
                        <span className="font-medium">{MODULE_LABELS[module] ?? module}</span>
                      </button>
                    ) : (
                      <span className="font-medium">{MODULE_LABELS[module] ?? module}</span>
                    )}
                  </td>
                  {ALL_PERMISSION_ACTIONS.map((action) => (
                    <td key={action} className="px-2 py-2.5 text-center">
                      <Checkbox
                        checked={!!matrix[module]?.[action]}
                        onCheckedChange={() => toggleCell(module, action)}
                        disabled={readOnly}
                        aria-label={`${MODULE_LABELS[module]} ${ACTION_LABELS[action]}`}
                      />
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function PermissionMatrixSummary({ permissions }: { permissions: string[] }) {
  const enabled = matrixToPermissions(permissionsToMatrix(permissions))
  const modules = new Set(enabled.map((p) => p.split('.')[0]))

  return (
    <div className="flex flex-wrap gap-1.5">
      {Array.from(modules).slice(0, 6).map((m) => (
        <span
          key={m}
          className="inline-flex items-center rounded-full bg-[var(--color-primary)]/10 px-2 py-0.5 text-xs font-medium text-[var(--color-secondary)]"
        >
          {MODULE_LABELS[m] ?? m}
        </span>
      ))}
      {modules.size > 6 && (
        <span className="text-xs text-[var(--color-muted)]">+{modules.size - 6} more</span>
      )}
    </div>
  )
}
