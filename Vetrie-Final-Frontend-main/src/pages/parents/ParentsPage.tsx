import { useState, useCallback, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Heart, UserPlus, Pencil, Mail, Phone, User, Hash, Eye, Users } from 'lucide-react'
import type { Parent } from '@/features/school/types/parent'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useParents, useParentMutations } from '@/features/school/hooks/useSchool'
import { schoolService } from '@/features/school/services/schoolService'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { ParentFormDialog } from '@/features/school/components/ParentFormDialog'
import { ParentProfileDialog } from '@/features/school/components/ParentProfileDialog'
import { FamilyManagementPanel } from '@/features/school/components/FamilyManagementPanel'
import { ParentStatusBadge } from '@/features/school/components/StatusBadges'
import { ApiError } from '@/lib/http'
import {
  Button, Card, CardContent, DataTable, exportToCsv, TableRowActions,
  ConfirmDialog, Avatar, AvatarFallback,
  AdvancedSearch, type AdvancedSearchField,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const PARENT_SEARCH_FIELDS: AdvancedSearchField[] = [
  { value: 'all', label: 'All Fields', placeholder: 'Search parents by ID, name, mobile, email...', icon: Heart, inputType: 'text' },
  { value: 'id', label: 'Parent ID', placeholder: 'Enter Parent ID', icon: Hash, inputType: 'text' },
  { value: 'parentName', label: 'Parent Name', placeholder: 'Enter Parent Name', icon: User, inputType: 'text' },
  { value: 'phone', label: 'Mobile Number', placeholder: 'Enter Mobile Number', icon: Phone, inputType: 'tel' },
  { value: 'email', label: 'Email Address', placeholder: 'Enter Email Address', icon: Mail, inputType: 'email' },
]

export default function ParentsPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [searchParams, setSearchParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [searchBy, setSearchBy] = useState('all')
  const [draftSearch, setDraftSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Parent | null>(null)
  const [viewingParentId, setViewingParentId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Parent | null>(null)
  const [forceDeletePrompt, setForceDeletePrompt] = useState<Parent | null>(null)

  const tabParam = searchParams.get('tab')
  const familyIdParam = searchParams.get('familyId')
  const [activeTab, setActiveTab] = useState<'parents' | 'families'>(
    tabParam === 'families' ? 'families' : 'parents',
  )

  useEffect(() => {
    if (tabParam === 'families') setActiveTab('families')
    else if (tabParam === 'parents') setActiveTab('parents')
  }, [tabParam])

  const viewParam = searchParams.get('view')
  useEffect(() => {
    if (viewParam) {
      setViewingParentId(viewParam)
    }
  }, [viewParam])

  const closeProfileView = () => {
    setViewingParentId(null)
    if (searchParams.has('view')) {
      const next = new URLSearchParams(searchParams)
      next.delete('view')
      setSearchParams(next, { replace: true })
    }
  }

  const { data, isLoading, isFetching, isError, refetch } = useParents({
    ...scope,
    page,
    limit: 10,
    searchBy: appliedSearch ? searchBy : undefined,
    search: appliedSearch,
    sortBy,
    sortOrder,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { create, update, remove } = useParentMutations()

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<Parent>[] = [
    {
      id: 'name', header: 'Parent / Guardian', sortable: true,
      cell: (row) => (
        <button
          type="button"
          onClick={() => setViewingParentId(row.id)}
          className="flex items-center gap-3 text-left hover:opacity-85 transition-opacity"
        >
          <Avatar className="h-8 w-8">
            <AvatarFallback>{row.firstName[0]}{row.lastName[0]}</AvatarFallback>
          </Avatar>
          <div>
            <p className="font-medium text-[#082B4C] hover:underline">{row.firstName} {row.lastName}</p>
            <p className="text-xs text-[var(--color-muted)] capitalize">
              {row.relation} · <span className="font-mono">{row.id}</span>
            </p>
          </div>
        </button>
      ),
    },
    { id: 'email', header: 'Email', accessorKey: 'email', sortable: true },
    { id: 'phone', header: 'Phone', accessorKey: 'phone' },
    {
      id: 'children', header: 'Children',
      cell: (row) => row.childrenNames?.length
        ? row.childrenNames.join(', ')
        : <span className="text-[var(--color-muted)]">—</span>,
    },
    { id: 'status', header: 'Status', cell: (row) => <ParentStatusBadge status={row.status} /> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Parents &amp; Families"
        description="Manage parent and guardian records, linked siblings, and unique household directories."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#D5E6F2] bg-white p-1">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('parents')
                  const next = new URLSearchParams(searchParams)
                  next.set('tab', 'parents')
                  next.delete('familyId')
                  setSearchParams(next, { replace: true })
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'parents'
                    ? 'bg-[#082B4C] text-white'
                    : 'text-[#52677D] hover:text-[#082B4C]'
                }`}
              >
                <Heart className="inline h-3.5 w-3.5 mr-1" />
                Parents
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('families')
                  const next = new URLSearchParams(searchParams)
                  next.set('tab', 'families')
                  setSearchParams(next, { replace: true })
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'families'
                    ? 'bg-[#008C95] text-white'
                    : 'text-[#52677D] hover:text-[#082B4C]'
                }`}
              >
                <Users className="inline h-3.5 w-3.5 mr-1" />
                Families
              </button>
            </div>
            {can('parent.create') && (
              <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
                <UserPlus className="h-4 w-4 mr-2" /> Add Parent
              </Button>
            )}
          </div>
        }
      />

      {activeTab === 'families' ? (
        <FamilyManagementPanel
          initialFamilyId={familyIdParam}
          onOpenParent={(parentId) => setViewingParentId(parentId)}
          canManage={can('parent.update')}
        />
      ) : (
      <Card>
        <CardContent className="p-6">
          <DataTable
            data={data?.data ?? []}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="parents"
            onExport={async () => {
              const res = await schoolService.getParents({
                ...scope,
                page: 1,
                limit: 5000,
                searchBy: appliedSearch ? searchBy : undefined,
                search: appliedSearch || undefined,
                status: statusFilter !== 'all' ? statusFilter : undefined,
              })
              exportToCsv(res.data, columns, 'parents')
            }}
            activeFilterCount={(appliedSearch ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0)}
            advancedSearch={
              <AdvancedSearch
                fields={PARENT_SEARCH_FIELDS}
                searchBy={searchBy}
                searchValue={draftSearch}
                onSearchByChange={(next) => {
                  setSearchBy(next)
                  setDraftSearch('')
                  setAppliedSearch('')
                  setPage(1)
                }}
                onSearchValueChange={setDraftSearch}
                onSearch={() => {
                  setAppliedSearch(draftSearch.trim())
                  setPage(1)
                }}
                onReset={() => {
                  setSearchBy('all')
                  setDraftSearch('')
                  setAppliedSearch('')
                  setStatusFilter('all')
                  setPage(1)
                }}
                isFetching={isFetching}
              />
            }
            toolbar={
              <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1) }}>
                <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No parents found"
            emptyDescription="Add parent records or register a student with parent details."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-500/10">
                      <Heart className="h-5 w-5 text-pink-500" />
                    </div>
                    <div>
                      <p className="font-semibold">{row.firstName} {row.lastName}</p>
                      <p className="text-xs text-[var(--color-muted)] capitalize">{row.relation}</p>
                    </div>
                  </div>
                  <ParentStatusBadge status={row.status} />
                </div>
                <div className="grid grid-cols-1 gap-1 text-sm text-[var(--color-muted)]">
                  <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{row.email}</span>
                  <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{row.phone}</span>
                </div>
                {row.childrenNames?.length ? (
                  <p className="text-sm">Children: {row.childrenNames.join(', ')}</p>
                ) : null}
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => setViewingParentId(row.id)}>
                    <Eye className="h-3.5 w-3.5 mr-1" /> Profile
                  </Button>
                  {can('parent.update') && (
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => { setEditing(row); setFormOpen(true) }}>
                      <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                    </Button>
                  )}
                </div>
              </div>
            )}
            rowActions={(row) => (
              <TableRowActions
                viewLabel="View parent profile"
                editLabel="Edit parent"
                deleteLabel="Delete parent"
                onView={() => setViewingParentId(row.id)}
                onEdit={can('parent.update') ? () => { setEditing(row); setFormOpen(true) } : undefined}
                onDelete={can('parent.delete') ? () => setDeleting(row) : undefined}
              />
            )}
          />
        </CardContent>
      </Card>
      )}

      <ParentProfileDialog
        parentId={viewingParentId}
        onClose={closeProfileView}
        onEditParent={can('parent.update') ? (p) => { setEditing(p); setFormOpen(true) } : undefined}
      />

      <ParentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        parent={editing}
        scope={scope}
        isLoading={create.isPending || update.isPending}
        onSelectExistingParent={(existing) => setViewingParentId(existing.id)}
        onSubmit={(formData) => {
          const payload = {
            ...formData,
            ...scope,
            occupation: formData.occupation || undefined,
            alternatePhone: formData.alternatePhone || undefined,
            emergencyContact: formData.emergencyContact || undefined,
            childrenIds: editing?.childrenIds ?? [],
          }
          if (editing) {
            update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(payload, { onSuccess: () => setFormOpen(false) })
          }
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Remove parent?"
        description={`Remove "${deleting?.firstName} ${deleting?.lastName}"? Linked parents cannot be deleted until unlinked.`}
        confirmLabel="Remove"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => setDeleting(null),
            onError: (err) => {
              if (err instanceof ApiError && (err.code === 'LINKED_RECORD_EXISTS' || err.statusCode === 409)) {
                const target = deleting
                setDeleting(null)
                setForceDeletePrompt(target)
              }
            },
          })
        }
      />

      <ConfirmDialog
        open={!!forceDeletePrompt}
        onOpenChange={() => setForceDeletePrompt(null)}
        title="Parent is linked to student(s)"
        description={`"${forceDeletePrompt?.firstName} ${forceDeletePrompt?.lastName}" is currently linked to ${forceDeletePrompt?.childrenIds?.length || 1} student(s). Unlink from all students and remove this parent record anyway?`}
        confirmLabel="Unlink & Remove"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() =>
          forceDeletePrompt &&
          remove.mutate(
            { id: forceDeletePrompt.id, force: true },
            { onSuccess: () => setForceDeletePrompt(null) },
          )
        }
      />
    </div>
  )
}
