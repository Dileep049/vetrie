import { useState } from 'react'
import { HelpCircle, Plus, MessageSquare, ChevronDown, ChevronUp } from 'lucide-react'
import type { SupportTicket } from '@/features/support/types'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useFaqs, useTickets, useTicketMutations } from '@/features/support/hooks/useSupport'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { APP_NAME } from '@/constants/app'
import { TicketFormDialog } from '@/features/support/components/TicketFormDialog'
import {
  TicketPriorityBadge, TicketStatusBadge, TicketCategoryBadge,
} from '@/features/support/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, Tabs, TabsList, TabsTrigger, TabsContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

function FaqAccordion({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border border-[var(--color-border)] rounded-xl overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center justify-between p-4 text-left hover:bg-[var(--color-muted)]/5 transition-colors"
        onClick={() => setOpen(!open)}
      >
        <span className="font-medium text-sm pr-4">{question}</span>
        {open ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 text-sm text-[var(--color-muted)] border-t border-[var(--color-border)] pt-3">
          {answer}
        </div>
      )}
    </div>
  )
}

export default function HelpPage() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const [ticketOpen, setTicketOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const { data: faqs, isLoading: faqsLoading } = useFaqs()
  const { data: tickets, isLoading, isError, refetch } = useTickets({
    ...scope, page, limit: 10, search,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { create } = useTicketMutations()

  const columns: TableColumn<SupportTicket>[] = [
    {
      id: 'subject', header: 'Subject',
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
            <MessageSquare className="h-4 w-4 text-[var(--color-primary)]" />
          </div>
          <div>
            <p className="font-medium">{row.subject}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.userName}</p>
          </div>
        </div>
      ),
    },
    { id: 'category', header: 'Category', cell: (row) => <TicketCategoryBadge category={row.category} /> },
    { id: 'priority', header: 'Priority', cell: (row) => <TicketPriorityBadge priority={row.priority} /> },
    { id: 'status', header: 'Status', cell: (row) => <TicketStatusBadge status={row.status} /> },
    { id: 'createdAt', header: 'Created', cell: (row) => formatDate(row.createdAt) },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Help Desk"
        description={`FAQs, support tickets, and ${APP_NAME} platform assistance.`}
        actions={
          <Button onClick={() => setTicketOpen(true)}>
            <Plus className="h-4 w-4 mr-2" /> New Ticket
          </Button>
        }
      />

      <Tabs defaultValue="faq">
        <TabsList>
          <TabsTrigger value="faq">FAQ</TabsTrigger>
          <TabsTrigger value="tickets">My Tickets</TabsTrigger>
        </TabsList>

        <TabsContent value="faq" className="mt-6">
          <Card>
            <CardContent className="p-6 space-y-3">
              {faqsLoading && <p className="text-sm text-[var(--color-muted)]">Loading FAQs...</p>}
              {(faqs ?? []).map((faq) => (
                <FaqAccordion key={faq.id} question={faq.question} answer={faq.answer} />
              ))}
              {!faqsLoading && (faqs ?? []).length === 0 && (
                <div className="text-center py-12 text-[var(--color-muted)]">
                  <HelpCircle className="h-12 w-12 mx-auto mb-3 opacity-40" />
                  <p>No FAQs available</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tickets" className="mt-6">
          <Card>
            <CardContent className="p-6">
              <DataTable
                data={tickets?.data ?? []}
                columns={columns}
                isLoading={isLoading}
                isError={isError}
                onRetry={refetch}
                searchPlaceholder="Search tickets..."
                searchValue={search}
                onSearch={setSearch}
                page={page}
                totalPages={tickets?.meta.totalPages ?? 1}
                onPageChange={setPage}
                exportFilename="support-tickets"
                toolbar={
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                      <SelectItem value="closed">Closed</SelectItem>
                    </SelectContent>
                  </Select>
                }
                emptyTitle="No support tickets"
                emptyDescription="Raise a ticket if you need help."
                renderMobileCard={(row) => (
                  <div className="space-y-2">
                    <div className="flex items-start justify-between">
                      <p className="font-semibold">{row.subject}</p>
                      <TicketStatusBadge status={row.status} />
                    </div>
                    <div className="flex gap-2">
                      <TicketCategoryBadge category={row.category} />
                      <TicketPriorityBadge priority={row.priority} />
                    </div>
                    {row.resolution && (
                      <p className="text-xs text-[var(--color-muted)]">{row.resolution}</p>
                    )}
                  </div>
                )}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <TicketFormDialog
        open={ticketOpen}
        onOpenChange={setTicketOpen}
        isLoading={create.isPending}
        onSubmit={(formData) => {
          if (!user) return
          create.mutate({
            ...formData,
            ...scope,
            userId: user.id,
            userName: `${user.firstName} ${user.lastName}`,
            userEmail: user.email,
            status: 'open',
          }, { onSuccess: () => setTicketOpen(false) })
        }}
      />
    </div>
  )
}
