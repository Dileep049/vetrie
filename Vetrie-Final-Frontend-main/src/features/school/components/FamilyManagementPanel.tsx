import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  Download,
  Eye,
  GraduationCap,
  Heart,
  RotateCcw,
  Search,
  Sparkles,
  Users,
} from 'lucide-react'
import type { TableColumn } from '@/types/common'
import type { FamilyDirectoryItem } from '../types/parent'
import type { AcademicYear } from '@/features/setup/types'
import { useResource } from '@/features/setup/hooks/useSetupData'
import { useFamilyDashboard, useSchoolClasses } from '../hooks/useSchool'
import { useTenantScope } from '../hooks/useTenantScope'
import { schoolService } from '../services/schoolService'
import { FamilyDetailDialog } from './FamilyDetailDialog'
import {
  Badge,
  Button,
  Card,
  CardContent,
  DataTable,
  exportToCsv,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'

interface FamilyManagementPanelProps {
  initialFamilyId?: string | null
  onOpenParent?: (parentId: string) => void
  canManage?: boolean
}

export function FamilyManagementPanel({
  initialFamilyId = null,
  onOpenParent,
  canManage = true,
}: FamilyManagementPanelProps) {
  const scope = useTenantScope()
  const { data: academicYears = [] } = useResource<AcademicYear>('years')
  const { data: classesData } = useSchoolClasses({ ...scope, limit: 100, status: 'active' })
  const classes = useMemo(() => classesData?.data ?? [], [classesData?.data])

  const [page, setPage] = useState(1)
  const [searchDraft, setSearchDraft] = useState('')
  const [searchApplied, setSearchApplied] = useState('')
  const [status, setStatus] = useState('all')
  const [academicYear, setAcademicYear] = useState('all')
  const [campus, setCampus] = useState('all')
  const [classFilter, setClassFilter] = useState('all')
  const [sectionFilter, setSectionFilter] = useState('all')
  const [childrenCount, setChildrenCount] = useState('all')
  const [viewingFamilyId, setViewingFamilyId] = useState<string | null>(initialFamilyId)

  const queryParams = {
    ...scope,
    page,
    limit: 10,
    search: searchApplied || undefined,
    status: status !== 'all' ? status : undefined,
    academicYear: academicYear !== 'all' ? academicYear : undefined,
    campus: campus !== 'all' ? campus : undefined,
    class: classFilter !== 'all' ? classFilter : undefined,
    section: sectionFilter !== 'all' ? sectionFilter : undefined,
    childrenCount: childrenCount !== 'all' ? childrenCount : undefined,
  }

  const { data, isLoading, isError, refetch } = useFamilyDashboard(queryParams)

  const selectedClass = useMemo(
    () => classes.find((c) => c.gradeLabel === classFilter),
    [classes, classFilter],
  )
  const sectionOptions = selectedClass?.sections ?? []

  const summary = data?.summary ?? {
    totalUniqueFamilies: 0,
    activeEnrolledFamilies: 0,
    pipelineFamilies: 0,
    multiChildFamilies: 0,
    singleChildFamilies: 0,
    newFamiliesThisAcademicYear: 0,
    pendingMatchReviews: 0,
  }

  const summaryCards = [
    { label: 'Total Unique Families', value: summary.totalUniqueFamilies, icon: Users, accent: 'text-[#082B4C] bg-[#EDF6FA]' },
    { label: 'Active Enrolled Families', value: summary.activeEnrolledFamilies, icon: GraduationCap, accent: 'text-emerald-700 bg-emerald-50' },
    { label: 'Pipeline Families', value: summary.pipelineFamilies, icon: Sparkles, accent: 'text-sky-700 bg-sky-50' },
    { label: 'Multi-Child Families', value: summary.multiChildFamilies, icon: Heart, accent: 'text-[#008C95] bg-teal-50' },
    { label: 'Single-Child Families', value: summary.singleChildFamilies, icon: Users, accent: 'text-indigo-700 bg-indigo-50' },
    { label: 'New This Year', value: summary.newFamiliesThisAcademicYear, icon: Building2, accent: 'text-purple-700 bg-purple-50' },
    { label: 'Pending Reviews', value: summary.pendingMatchReviews, icon: AlertTriangle, accent: 'text-amber-700 bg-amber-50' },
  ]

  const columns: TableColumn<FamilyDirectoryItem>[] = [
    {
      id: 'familyCode',
      header: 'Family ID',
      exportValue: (row) => row.familyCode,
      cell: (row) => (
        <span className="font-mono text-xs font-semibold text-[#008C95]">
          {row.familyCode}
        </span>
      ),
    },
    {
      id: 'familyName',
      header: 'Family / Parents',
      exportValue: (row) => `${row.familyName} (${row.parentNames.join(', ')})`,
      cell: (row) => (
        <div>
          <p className="font-semibold text-[#082B4C]">{row.familyName}</p>
          <p className="text-xs text-[var(--color-muted)]">
            {row.parentNames.join(' · ') || 'No linked parents'}
          </p>
        </div>
      ),
    },
    {
      id: 'contact',
      header: 'Primary Contact',
      exportValue: (row) => `${row.primaryPhone} / ${row.primaryEmail}`,
      cell: (row) => (
        <div className="text-xs">
          <p className="font-medium text-[#082B4C]">{row.primaryPhone || '—'}</p>
          <p className="text-[var(--color-muted)]">{row.primaryEmail || '—'}</p>
        </div>
      ),
    },
    {
      id: 'children',
      header: 'Children',
      exportValue: (row) =>
        row.students.map((s) => `${s.name} (${s.class}-${s.section})`).join('; '),
      cell: (row) => (
        <div className="space-y-1">
          <Badge variant="outline" className="text-[11px]">
            {row.childrenCount} child{row.childrenCount === 1 ? '' : 'ren'}
            {row.enrolledCount > 0 ? ` · ${row.enrolledCount} enrolled` : ''}
            {row.pipelineCount > 0 ? ` · ${row.pipelineCount} pipeline` : ''}
          </Badge>
          <p className="text-xs text-[#52677D] truncate max-w-[260px]">
            {row.students.map((s) => `${s.name} (${s.class}-${s.section})`).join(', ') ||
              row.pipelineAdmissions.map((a) => `${a.name} (${a.applyingForClass})`).join(', ') ||
              '—'}
          </p>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      exportValue: (row) => row.status,
      cell: (row) => (
        <Badge
          variant={
            row.status === 'active' ? 'success' : row.status === 'pipeline' ? 'default' : 'secondary'
          }
          className="capitalize"
        >
          {row.status}
        </Badge>
      ),
    },
  ]

  const handleExport = async () => {
    const res = await schoolService.getFamilyDashboard({ ...queryParams, page: 1, limit: 500 })
    exportToCsv(res.data, columns, 'vetriea-families')
  }

  return (
    <div className="space-y-5">
      {/* Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {summaryCards.map((c) => (
          <Card key={c.label} className="border-[#D5E6F2]">
            <CardContent className="p-3.5 space-y-1.5">
              <div className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${c.accent}`}>
                <c.icon className="h-4 w-4" />
              </div>
              <p className="text-xl font-extrabold text-[#082B4C]">{c.value}</p>
              <p className="text-[11px] font-medium text-[#52677D] leading-tight">{c.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters & Search */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="lg:col-span-2 flex gap-2">
              <Input
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setSearchApplied(searchDraft.trim())
                    setPage(1)
                  }
                }}
                placeholder="Search Family ID, parent, child, phone..."
                leftIcon={<Search className="h-4 w-4" />}
              />
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setSearchApplied(searchDraft.trim())
                  setPage(1)
                }}
              >
                Search
              </Button>
            </div>

            <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1) }}>
              <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Family Statuses</SelectItem>
                <SelectItem value="active">Active Enrolled</SelectItem>
                <SelectItem value="pipeline">Admission Pipeline</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>

            <Select value={childrenCount} onValueChange={(v) => { setChildrenCount(v); setPage(1) }}>
              <SelectTrigger><SelectValue placeholder="Children Count" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sizes</SelectItem>
                <SelectItem value="1">Single Child</SelectItem>
                <SelectItem value="2+">Multi-Child (Siblings)</SelectItem>
              </SelectContent>
            </Select>

            <Select value={academicYear} onValueChange={(v) => { setAcademicYear(v); setPage(1) }}>
              <SelectTrigger><SelectValue placeholder="Academic Year" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Academic Years</SelectItem>
                {academicYears.map((y) => (
                  <SelectItem key={y.id} value={y.label}>{y.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex gap-2">
              <Select
                value={classFilter}
                onValueChange={(v) => {
                  setClassFilter(v)
                  setSectionFilter('all')
                  setPage(1)
                }}
              >
                <SelectTrigger><SelectValue placeholder="Class" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Classes</SelectItem>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.gradeLabel}>{c.gradeLabel}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {sectionOptions.length > 0 && (
                <Select value={sectionFilter} onValueChange={(v) => { setSectionFilter(v); setPage(1) }}>
                  <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {sectionOptions.map((s) => (
                      <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--color-muted)]">
              Unique families are grouped by confirmed verified parent &amp; student links — distinct from total student count.
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearchDraft('')
                  setSearchApplied('')
                  setStatus('all')
                  setAcademicYear('all')
                  setCampus('all')
                  setClassFilter('all')
                  setSectionFilter('all')
                  setChildrenCount('all')
                  setPage(1)
                }}
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => void handleExport()}>
                <Download className="h-3.5 w-3.5 mr-1" /> Export CSV
              </Button>
            </div>
          </div>

          <DataTable
            data={data?.data ?? []}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            emptyTitle="No confirmed families found"
            emptyDescription="Verified parents and enrolled children automatically generate distinct Family IDs."
            rowActions={(row) => (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setViewingFamilyId(row.id)}
              >
                <Eye className="h-3.5 w-3.5 mr-1.5" />
                View Family
              </Button>
            )}
            renderMobileCard={(row) => (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#008C95]">{row.familyCode}</span>
                    <p className="font-semibold text-[#082B4C]">{row.familyName}</p>
                    <p className="text-xs text-[#52677D]">{row.parentNames.join(', ')}</p>
                  </div>
                  <Badge variant="outline" className="capitalize">{row.status}</Badge>
                </div>
                <p className="text-xs text-[#52677D]">
                  {row.childrenCount} children · {row.primaryPhone || '—'}
                </p>
                <Button size="sm" variant="outline" className="w-full" onClick={() => setViewingFamilyId(row.id)}>
                  <Eye className="h-3.5 w-3.5 mr-1.5" /> Open Family Profile
                </Button>
              </div>
            )}
          />
        </CardContent>
      </Card>

      <FamilyDetailDialog
        familyId={viewingFamilyId}
        onClose={() => setViewingFamilyId(null)}
        onOpenParent={(parentId) => {
          setViewingFamilyId(null)
          onOpenParent?.(parentId)
        }}
        canManage={canManage}
      />
    </div>
  )
}
