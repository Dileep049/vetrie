import { useEffect, useState } from 'react'
import { CheckCircle2, GraduationCap, Search } from 'lucide-react'
import type { Admission } from '../types/admission'
import { schoolService } from '../services/schoolService'
import { AdmissionStatusBadge } from './StatusBadges'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'

interface AdmissionPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tenantId?: string
  schoolId?: string
  onSelect: (admission: Admission) => void
}

const SEARCH_FIELDS = [
  { value: 'all', label: 'All Fields', placeholder: 'Search Application No., Admission No., Student Name, Mobile...' },
  { value: 'applicationNumber', label: 'Application Number', placeholder: 'Enter Application Number' },
  { value: 'admissionNumber', label: 'Admission Number', placeholder: 'Enter Admission Number' },
  { value: 'studentName', label: 'Student Name', placeholder: 'Enter Student Name' },
  { value: 'parentPhone', label: 'Parent Mobile Number', placeholder: 'Enter Parent Mobile Number' },
]

export function AdmissionPickerDialog({
  open,
  onOpenChange,
  tenantId,
  schoolId,
  onSelect,
}: AdmissionPickerDialogProps) {
  const [searchBy, setSearchBy] = useState('all')
  const [searchText, setSearchText] = useState('')
  const [items, setItems] = useState<Admission[]>([])
  const [loading, setLoading] = useState(false)

  const fetchItems = async (overrideSearch?: string) => {
    setLoading(true)
    try {
      const q = overrideSearch !== undefined ? overrideSearch : searchText
      const res = await schoolService.getRegistrationAdmissions({
        tenantId,
        schoolId,
        searchBy: q.trim() ? searchBy : undefined,
        search: q.trim() || undefined,
        limit: 25,
      })
      setItems(res.data)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      void fetchItems()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tenantId, schoolId])

  const activeField = SEARCH_FIELDS.find((f) => f.value === searchBy) ?? SEARCH_FIELDS[0]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader module="admission">
          <DialogTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5" />
            Import from Admission
          </DialogTitle>
          <DialogDescription>
            Select an application or approved admission to import student, parent, and document records. Already enrolled records are excluded.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#D5E5F1] bg-[#F7FBFE] p-3">
            <div className="w-48">
              <Select
                value={searchBy}
                onValueChange={(v) => {
                  setSearchBy(v)
                  setSearchText('')
                  void fetchItems('')
                }}
              >
                <SelectTrigger className="h-9 text-xs bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SEARCH_FIELDS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1 min-w-[220px]">
              <Input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void fetchItems()
                  }
                }}
                placeholder={activeField.placeholder}
              />
            </div>
            <Button type="button" size="sm" onClick={() => void fetchItems()} isLoading={loading}>
              <Search className="h-3.5 w-3.5 mr-1.5" />
              Search
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSearchBy('all')
                setSearchText('')
                void fetchItems('')
              }}
            >
              Reset
            </Button>
          </div>

          <div className="rounded-2xl border border-[var(--color-border)] overflow-x-auto bg-white">
            <table className="w-full text-sm">
              <thead className="bg-[#EFF7FC] text-xs font-semibold text-[#082B4C]">
                <tr>
                  <th className="px-3.5 py-2.5 text-left">Application / Adm No.</th>
                  <th className="px-3.5 py-2.5 text-left">Student Name</th>
                  <th className="px-3.5 py-2.5 text-left">Parent Name</th>
                  <th className="px-3.5 py-2.5 text-left">Mobile Number</th>
                  <th className="px-3.5 py-2.5 text-left">Class</th>
                  <th className="px-3.5 py-2.5 text-left">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[var(--color-muted)]">
                      Searching eligible admission records...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[var(--color-muted)]">
                      No eligible non-enrolled admissions matched your search criteria.
                    </td>
                  </tr>
                ) : (
                  items.map((adm) => (
                    <tr key={adm.id} className="hover:bg-[#F8FCFF]">
                      <td className="px-3.5 py-2.5 font-mono text-xs">
                        <div className="font-semibold text-[#082B4C]">
                          {adm.applicationNumber || adm.enrollmentNumber || adm.id}
                        </div>
                        {adm.enquiryId ? (
                          <div className="text-[11px] text-[var(--color-muted)]">
                            Enq: {adm.enquiryId}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium">
                        {adm.applicantFirstName} {adm.applicantLastName}
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--color-muted)]">{adm.parentName}</td>
                      <td className="px-3.5 py-2.5 text-[var(--color-muted)]">{adm.parentPhone}</td>
                      <td className="px-3.5 py-2.5">
                        Class {adm.allocatedClass || adm.applyingForClass}
                        {adm.allocatedSection ? `-${adm.allocatedSection}` : ''}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <AdmissionStatusBadge status={adm.status} />
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            onOpenChange(false)
                            onSelect(adm)
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                          Import
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
