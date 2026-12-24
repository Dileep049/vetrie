import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Boxes,
  Database,
  GitBranch,
  LayoutGrid,
  Search,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { APP_NAME } from '@/constants/app'
import {
  MODAL_REGISTRY,
  MODEL_REGISTRY,
  DOMAIN_ROUTES,
  REGISTRY_STATS,
  type RegistryStatus,
} from '@/constants/systemRegistry'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { cn } from '@/utils/cn'

const STATUS_LABEL: Record<RegistryStatus, string> = {
  connected: 'Connected',
  orphan: 'Orphan',
  'no-modal': 'No modal',
  'no-api': 'No API',
  primitive: 'Primitive',
}

function StatusBadge({ status }: { status: RegistryStatus }) {
  const variant =
    status === 'connected'
      ? 'success'
      : status === 'orphan'
        ? 'danger'
        : status === 'primitive'
          ? 'secondary'
          : 'outline'
  return <Badge variant={variant}>{STATUS_LABEL[status]}</Badge>
}

function FilterBar({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
}) {
  return (
    <div className="relative max-w-md">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-9"
      />
    </div>
  )
}

function matchSearch(query: string, ...fields: (string | undefined)[]) {
  if (!query.trim()) return true
  const q = query.toLowerCase()
  return fields.some((f) => f?.toLowerCase().includes(q))
}

export default function SystemRegistryPage() {
  const [tab, setTab] = useState('modals')
  const [search, setSearch] = useState('')

  const filteredModals = useMemo(
    () =>
      MODAL_REGISTRY.filter((m) =>
        matchSearch(
          search,
          m.component,
          m.entity,
          m.page,
          m.apiRoute,
          m.backendModel,
          m.file,
          m.status,
        ),
      ),
    [search],
  )

  const filteredModels = useMemo(
    () =>
      MODEL_REGISTRY.filter((m) =>
        matchSearch(search, m.model, m.collection, m.typeInterface, m.page, m.modal, m.apiRoute),
      ),
    [search],
  )

  const filteredRoutes = useMemo(
    () =>
      DOMAIN_ROUTES.filter((r) =>
        matchSearch(search, r.route, r.description, r.triggeredFrom, ...r.models),
      ),
    [search],
  )

  const statCards = [
    { label: 'Form modals', value: REGISTRY_STATS.totalModals, icon: LayoutGrid },
    { label: 'Connected', value: REGISTRY_STATS.connectedModals, icon: CheckCircle2 },
    { label: 'Orphan / gap', value: REGISTRY_STATS.orphanModals + REGISTRY_STATS.modelsNoModal, icon: AlertTriangle },
    { label: 'DB models', value: REGISTRY_STATS.totalModels, icon: Database },
    { label: 'Zod schemas', value: REGISTRY_STATS.zodSchemas, icon: Boxes },
    { label: 'Domain routes', value: REGISTRY_STATS.domainRoutes, icon: GitBranch },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Registry"
        description={`Browse all modals, database models, TypeScript schemas, and API interlinks across ${APP_NAME}.`}
      />

      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
        {statCards.map((stat) => {
          const Icon = stat.icon
          return (
            <Card key={stat.label}>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-[var(--color-muted)]">
                  <Icon className="h-4 w-4" />
                  <span className="text-xs">{stat.label}</span>
                </div>
                <p className="mt-1 text-2xl font-bold">{stat.value}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <Card className="border-[var(--color-primary)]/20 bg-[var(--color-primary)]/5">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <GitBranch className="h-4 w-4" />
            Standard data flow
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-[var(--color-muted)] font-mono overflow-x-auto">
          Page → FormDialog → Zod schema → use*Mutations → *Service → API route → crudFactory → Mongoose Model → MongoDB collection
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <TabsList>
            <TabsTrigger value="modals">Modals ({MODAL_REGISTRY.length})</TabsTrigger>
            <TabsTrigger value="models">Models ({MODEL_REGISTRY.length})</TabsTrigger>
            <TabsTrigger value="routes">Domain routes ({DOMAIN_ROUTES.length})</TabsTrigger>
            <TabsTrigger value="gaps">Gaps</TabsTrigger>
          </TabsList>
          <FilterBar value={search} onChange={setSearch} placeholder="Search registry…" />
        </div>

        <TabsContent value="modals" className="mt-4 space-y-3">
          {filteredModals.map((modal) => (
            <Card key={modal.id} className={cn(modal.status === 'orphan' && 'border-[var(--color-danger)]/40')}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{modal.component}</CardTitle>
                    <CardDescription>{modal.entity} · {modal.mode}</CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <StatusBadge status={modal.status} />
                    {modal.zodSchema && <Badge variant="outline">Zod</Badge>}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <RegistryField label="File" value={modal.file} mono />
                <RegistryField label="TypeScript" value={`${modal.typeInterface} (${modal.typeFile})`} />
                <RegistryField label="Backend model" value={`${modal.backendModel} → ${modal.collection}`} />
                <RegistryField label="API" value={modal.apiRoute} mono />
                <RegistryField label="Hook / Service" value={`${modal.hook} → ${modal.service}`} />
                <RegistryField
                  label="Page"
                  value={modal.pagePath !== '—' ? modal.page : modal.page}
                  link={modal.pagePath !== '—' ? modal.pagePath : undefined}
                />
                {modal.notes && (
                  <p className="sm:col-span-2 lg:col-span-3 text-xs text-[var(--color-muted)]">{modal.notes}</p>
                )}
                {modal.zodNote && (
                  <p className="sm:col-span-2 lg:col-span-3 text-xs text-[var(--color-muted)]">{modal.zodNote}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="models" className="mt-4">
          <div className="overflow-x-auto rounded-2xl border border-[#D8E7F3] bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#D8E7F3] bg-[#F4F9FD] text-left text-[11px] font-bold uppercase tracking-wider text-[#425D78]">
                  <th className="p-3.5">Model</th>
                  <th className="p-3.5">Collection</th>
                  <th className="p-3.5">TypeScript</th>
                  <th className="p-3.5">API route</th>
                  <th className="p-3.5">Modal</th>
                  <th className="p-3.5">Page</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F1F8]">
                {filteredModels.map((model) => (
                  <tr key={model.id} className="odd:bg-white even:bg-[#FAFDFE] hover:bg-[#EBF7FC]/80 transition-colors">
                    <td className="p-3 font-mono text-xs">{model.model}</td>
                    <td className="p-3 font-mono text-xs">{model.collection}</td>
                    <td className="p-3">
                      <span className="font-medium">{model.typeInterface}</span>
                      <p className="text-xs text-[var(--color-muted)]">{model.typeFile}</p>
                    </td>
                    <td className="p-3 font-mono text-xs">{model.apiRoute}</td>
                    <td className="p-3 text-xs">{model.modal ?? '—'}</td>
                    <td className="p-3">
                      {model.pagePath ? (
                        <Link to={model.pagePath} className="text-[var(--color-primary)] hover:underline text-xs">
                          {model.page}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="p-3">
                      <StatusBadge status={model.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="routes" className="mt-4 space-y-3">
          {filteredRoutes.map((route) => (
            <Card key={`${route.method}-${route.route}`}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <Badge variant="outline" className="font-mono shrink-0">{route.method}</Badge>
                <div className="flex-1 min-w-0">
                  <p className="font-mono text-sm font-medium">{route.route}</p>
                  <p className="text-sm text-[var(--color-muted)]">{route.description}</p>
                  <p className="text-xs text-[var(--color-muted)] mt-1">
                    Models: {route.models.join(', ')} · From: {route.triggeredFrom}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="gaps" className="mt-4 space-y-4">
          <Card className="border-[var(--color-danger)]/30">
            <CardHeader>
              <CardTitle className="text-base text-[var(--color-danger)]">Orphan modals (no page / no API)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {MODAL_REGISTRY.filter((m) => m.status === 'orphan').map((m) => (
                <div key={m.id} className="rounded-lg border border-[var(--color-border)] p-3 text-sm">
                  <p className="font-medium">{m.component}</p>
                  <p className="text-[var(--color-muted)]">{m.notes}</p>
                  <p className="font-mono text-xs mt-1">{m.file}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Models without form dialogs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {MODEL_REGISTRY.filter((m) => m.status === 'no-modal').map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] p-3 text-sm">
                  <div>
                    <p className="font-medium">{m.model} → {m.collection}</p>
                    <p className="text-[var(--color-muted)]">{m.notes}</p>
                  </div>
                  {m.pagePath && (
                    <Link to={m.pagePath} className="text-[var(--color-primary)] text-xs flex items-center gap-1">
                      {m.page} <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Admission pipeline (multi-modal entity)</CardTitle>
              <CardDescription>One entity, four UI surfaces</CardDescription>
            </CardHeader>
            <CardContent className="font-mono text-xs space-y-1 text-[var(--color-muted)]">
              <p>AdmissionFormDialog → create/edit base enquiry fields</p>
              <p>AdmissionDetailModal → read-only full-screen journey view</p>
              <p>StageActionDialog → 22 pipeline stage actions (PUT + enroll)</p>
              <p>RevertStageDialog → typed confirm + stage rollback</p>
              <p className="pt-2">Type: features/school/types/admission.ts (Admission + nested sub-docs)</p>
              <p>Collection: admissions · API: /school/admissions · POST /admissions/:id/enroll</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function RegistryField({
  label,
  value,
  mono,
  link,
}: {
  label: string
  value: string
  mono?: boolean
  link?: string
}) {
  return (
    <div>
      <p className="text-xs text-[var(--color-muted)] mb-0.5">{label}</p>
      {link ? (
        <Link to={link} className={cn('text-[var(--color-primary)] hover:underline', mono && 'font-mono text-xs')}>
          {value}
        </Link>
      ) : (
        <p className={cn(mono && 'font-mono text-xs break-all')}>{value}</p>
      )}
    </div>
  )
}
