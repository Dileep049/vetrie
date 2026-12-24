import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, Plus, Search, ShieldCheck, Trash2, XCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import type { EnquiryBoardOption, PreviousSchoolRecord } from '../types/admission'
import { schoolService } from '../services/schoolService'
import { apiDelete } from '@/lib/http'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from '@/components/ui'

interface PreviousSchoolDirectoryDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tenantId?: string
  schoolId?: string
  boards: EnquiryBoardOption[]
  onDirectoryChanged?: () => void
}

export function PreviousSchoolDirectoryDialog({
  open,
  onOpenChange,
  tenantId,
  schoolId,
  boards,
  onDirectoryChanged,
}: PreviousSchoolDirectoryDialogProps) {
  const [search, setSearch] = useState('')
  const [schools, setSchools] = useState<PreviousSchoolRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [country, setCountry] = useState('India')
  const [state, setState] = useState('')
  const [city, setCity] = useState('')
  const [locality, setLocality] = useState('')
  const [selectedBoards, setSelectedBoards] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const loadDirectory = async (q = search) => {
    setLoading(true)
    try {
      const res = await schoolService.getPreviousSchools({
        tenantId,
        schoolId,
        search: q.trim() || undefined,
        scopeAllLocations: true,
        limit: 100,
      })
      setSchools(res.data)
    } catch {
      setSchools([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      void loadDirectory('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tenantId, schoolId])

  const boardChoices = boards.filter(
    (b) => b.label !== 'Not Applicable' && b.label !== 'Other',
  )

  const handleAddMasterSchool = async () => {
    if (name.trim().length < 2 || !country.trim() || !city.trim() || selectedBoards.length === 0) {
      toast.error('Enter school name, country, city, and at least one board')
      return
    }
    setSaving(true)
    try {
      await schoolService.createPreviousSchool({
        tenantId,
        schoolId,
        name: name.trim(),
        country: country.trim(),
        state: state.trim() || undefined,
        city: city.trim(),
        locality: locality.trim() || undefined,
        board: selectedBoards[0],
        boards: selectedBoards,
      })
      setAdding(false)
      setName('')
      setState('')
      setCity('')
      setLocality('')
      setSelectedBoards([])
      await loadDirectory()
      onDirectoryChanged?.()
      toast.success('Verified school added to directory')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to save school')
    } finally {
      setSaving(false)
    }
  }

  const handleVerify = async (id: string, status: 'verified' | 'rejected') => {
    try {
      await schoolService.verifyPreviousSchool(id, status, false)
      await loadDirectory()
      onDirectoryChanged?.()
      toast.success(status === 'verified' ? 'School verified' : 'School rejected')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Action failed')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/school/previous-schools/${id}`)
      await loadDirectory()
      onDirectoryChanged?.()
      toast.success('School removed from directory')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader module="admission">
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            Previous School Directory Management
          </DialogTitle>
          <DialogDescription>
            Manage verified previous schools and approve newly submitted entries.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-1 items-center gap-2 min-w-[220px]">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void loadDirectory()
                  }
                }}
                placeholder="Search school, city, locality, or board..."
              />
              <Button type="button" size="sm" onClick={() => void loadDirectory()}>
                <Search className="h-3.5 w-3.5 mr-1" />
                Search
              </Button>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => setAdding((v) => !v)}>
              <Plus className="h-3.5 w-3.5 mr-1" />
              {adding ? 'Close Form' : 'Add Verified School'}
            </Button>
          </div>

          {adding && (
            <div className="rounded-2xl border border-[#BFE0EE] bg-[#F7FBFE] p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="School Name" value={name} onChange={(e) => setName(e.target.value)} required />
                <Input label="Locality" value={locality} onChange={(e) => setLocality(e.target.value)} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input label="Country" value={country} onChange={(e) => setCountry(e.target.value)} required />
                <Input label="State" value={state} onChange={(e) => setState(e.target.value)} />
                <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} required />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {boardChoices.map((b) => (
                  <Checkbox
                    key={b.id}
                    label={b.label}
                    checked={selectedBoards.includes(b.label)}
                    onCheckedChange={() =>
                      setSelectedBoards((prev) =>
                        prev.includes(b.label) ? prev.filter((x) => x !== b.label) : [...prev, b.label],
                      )
                    }
                  />
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setAdding(false)}>
                  Cancel
                </Button>
                <Button type="button" size="sm" isLoading={saving} onClick={() => void handleAddMasterSchool()}>
                  Save Verified School
                </Button>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[var(--color-border)] overflow-x-auto bg-white">
            <table className="w-full text-sm">
              <thead className="bg-[#EFF7FC] text-xs font-semibold text-[#082B4C]">
                <tr>
                  <th className="px-3.5 py-2.5 text-left">School Name</th>
                  <th className="px-3.5 py-2.5 text-left">Location</th>
                  <th className="px-3.5 py-2.5 text-left">Board / Syllabus</th>
                  <th className="px-3.5 py-2.5 text-left">Verification</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[var(--color-muted)]">
                      Loading directory...
                    </td>
                  </tr>
                ) : schools.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[var(--color-muted)]">
                      No school directory entries found.
                    </td>
                  </tr>
                ) : (
                  schools.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F8FCFF]">
                      <td className="px-3.5 py-2.5 font-medium text-[#082B4C]">
                        <div>{s.name}</div>
                        {s.locality && (
                          <div className="text-xs text-[var(--color-muted)]">{s.locality}</div>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-[#52677D]">
                        {[s.city, s.state, s.country].filter(Boolean).join(', ')}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs">
                        {(s.boards?.length ? s.boards : s.board ? [s.board] : []).join(', ') || '—'}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {s.isVerified ? (
                          <Badge className="bg-emerald-100 text-emerald-800 gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Verified
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-800 gap-1">
                            <Clock className="h-3 w-3" /> Pending
                          </Badge>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {!s.isVerified && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void handleVerify(s.id, 'verified')}
                            >
                              Verify
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-amber-700"
                            title="Reject school"
                            onClick={() => void handleVerify(s.id, 'rejected')}
                          >
                            <XCircle className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-rose-600"
                            title="Delete school"
                            onClick={() => void handleDelete(s.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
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
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
