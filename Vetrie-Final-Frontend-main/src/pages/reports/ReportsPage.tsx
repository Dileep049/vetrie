import { useState } from 'react'
import { BarChart3, Building2, Download, FileText, Loader2 } from 'lucide-react'
import type { GeneratedReport } from '@/features/finance/types/reports'
import { REPORT_DEFINITIONS } from '@/features/finance/types/reports'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAppBranding } from '@/features/setup/hooks/useSchoolBranding'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useReports, useReportMutations } from '@/features/finance/hooks/useFinance'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { formatCurrency, formatDate, formatNumber } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, CardHeader, CardTitle, CardDescription,
  DataTable, Badge,
} from '@/components/ui'

function formatReportType(type?: string) {
  return (type ?? 'report').replace(/_/g, ' ')
}

function formatSummaryKey(key: string) {
  return key.replace(/([A-Z])/g, ' $1').trim()
}

function formatSummaryValue(key: string, value: string | number): string {
  if (typeof value === 'string') return value
  if (key.toLowerCase().includes('count') || key === 'payments' || key === 'partial' || key === 'pending' || key === 'overdue' || key === 'students' || key === 'categories') {
    return formatNumber(value)
  }
  return formatCurrency(value)
}

export default function ReportsPage() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const { branding, logoUrl } = useAppBranding()
  const { can } = usePermissions()
  const [generating, setGenerating] = useState<string | null>(null)
  const [selectedReport, setSelectedReport] = useState<GeneratedReport | null>(null)

  const { data, isLoading, refetch } = useReports({ ...scope, limit: 20 })
  const { generate } = useReportMutations(scope)

  const handleGenerate = (type: typeof REPORT_DEFINITIONS[number]['type']) => {
    setGenerating(type)
    generate.mutate(
      { type, generatedBy: user ? `${user.firstName} ${user.lastName}` : undefined },
      { onSuccess: (report) => { setSelectedReport(report); setGenerating(null) }, onError: () => setGenerating(null) },
    )
  }

  const columns: TableColumn<GeneratedReport>[] = [
    {
      id: 'title', header: 'Report', sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
            <FileText className="h-4 w-4 text-[var(--color-primary)]" />
          </div>
          <div>
            <p className="font-medium">{row.title ?? 'Report'}</p>
            <p className="text-xs text-[var(--color-muted)] capitalize">{formatReportType(row.type)}</p>
          </div>
        </div>
      ),
    },
    { id: 'generatedAt', header: 'Generated', cell: (row) => formatDate(row.generatedAt) },
    { id: 'generatedBy', header: 'By', accessorKey: 'generatedBy' },
    {
      id: 'summary', header: 'Key Metrics',
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {Object.entries(row.summary ?? {}).slice(0, 3).map(([k, v]) => (
            <Badge key={k} variant="outline" className="text-xs">
              {formatSummaryKey(k)}: {formatSummaryValue(k, v)}
            </Badge>
          ))}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Reports" description="Generate and view financial reports." />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {REPORT_DEFINITIONS.map((def) => (
          <Card key={def.type} className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--color-primary)]" />
                {def.title}
              </CardTitle>
              <CardDescription className="text-xs">{def.description}</CardDescription>
            </CardHeader>
            <CardContent>
              {can('reports.create') && (
                <Button
                  size="sm"
                  className="w-full"
                  disabled={generating === def.type}
                  onClick={() => handleGenerate(def.type)}
                >
                  {generating === def.type
                    ? <><Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Generating...</>
                    : <><Download className="h-3.5 w-3.5 mr-1" /> Generate</>}
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {selectedReport && (
        <Card className="border-[var(--color-primary)]/30">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              {(resolveUploadUrl(selectedReport.school?.logoUrl) || logoUrl) ? (
                <img
                  src={resolveUploadUrl(selectedReport.school?.logoUrl) || logoUrl}
                  alt={selectedReport.school?.name || branding?.schoolName || user?.schoolName || 'School logo'}
                  className="h-10 w-10 shrink-0 rounded-xl border border-[var(--color-border)] bg-white object-contain p-0.5"
                />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                  <Building2 className="h-5 w-5" />
                </span>
              )}
              <div>
                <p className="text-xs font-semibold text-[var(--color-primary)]">
                  {selectedReport.school?.name || branding?.schoolName || user?.schoolName}
                </p>
                <CardTitle className="text-lg">{selectedReport.title}</CardTitle>
                <CardDescription>
                  Generated {formatDate(selectedReport.generatedAt)}
                  {(selectedReport.school?.address || branding?.address)
                    ? ` • ${selectedReport.school?.address || branding?.address}`
                    : ''}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {Object.entries(selectedReport.summary ?? {}).map(([key, value]) => (
                <div key={key} className="rounded-xl bg-[var(--color-muted)]/10 p-4 text-center">
                  <p className="text-2xl font-bold">{formatSummaryValue(key, value)}</p>
                  <p className="text-xs text-[var(--color-muted)] capitalize mt-1">
                    {formatSummaryKey(key)}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-6">
          <h3 className="font-semibold mb-4">Report History</h3>
          <DataTable
            data={data?.data ?? []}
            columns={columns}
            isLoading={isLoading}
            onRetry={refetch}
            exportFilename="reports"
            emptyTitle="No reports generated"
            emptyDescription="Generate a report using the cards above."
            renderMobileCard={(row) => (
              <div className="space-y-2">
                <p className="font-semibold">{row.title}</p>
                <p className="text-sm text-[var(--color-muted)]">{formatDate(row.generatedAt)}</p>
                <Button size="sm" variant="outline" className="w-full" onClick={() => setSelectedReport(row)}>
                  View Summary
                </Button>
              </div>
            )}
          />
        </CardContent>
      </Card>
    </div>
  )
}
